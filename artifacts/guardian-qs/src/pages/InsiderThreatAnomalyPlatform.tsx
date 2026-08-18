/**
 * FAM-IAP — Insider Threat & Anomaly Platform Dashboard
 * GP-#2805–#2814 · GP-NP-187
 *
 * UBA user registry, anomaly queue, case management, exfiltration monitor,
 * risk factor catalog.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_users:number; watchlist_users:number; high_risk_users:number; active_cases:number; avg_user_risk:number; open_anomalies:number; critical_anomalies:number; open_cases:number; exfil_events:number; high_risk_exfil:number; anomaly_types:number; }
interface IapUser { user_id:string; email:string; display_name:string|null; department:string|null; role:string|null; risk_score:number; peer_group:string|null; on_watchlist:boolean; active_case:boolean; }
interface Anomaly { anomaly_id:string; email:string|null; display_name:string|null; department:string|null; anomaly_type:string; description:string|null; score:number; severity:string; status:string; detected_at:string; }
interface Case { case_id:string; email:string|null; display_name:string|null; title:string; summary:string|null; investigator:string|null; risk_at_open:number; status:string; opened_at:string; closed_at:string|null; }
interface ExfilEvent { exfil_id:string; email:string|null; data_type:string|null; volume_mb:number|null; destination:string|null; channel:string; sensitivity:string; score:number; occurred_at:string; }
interface RiskFactor { factor:string; weight:number; }

const SEV_STYLE: Record<string,string> = { critical:"text-red-400 border-red-500/20", high:"text-orange-400 border-orange-500/15", medium:"text-amber-400/70 border-amber-500/10", low:"text-white/20 border-white/5" };
const CHAN_COLOR: Record<string,string> = { web:"text-sky-400/50",email:"text-indigo-400/50",usb:"text-orange-400/70",cloud_sync:"text-cyan-400/40",printer:"text-white/20",airdrop:"text-purple-400/40",vpn:"text-emerald-400/30" };
const riskColor = (r:number) => r>=70?"text-red-400":r>=50?"text-orange-400":r>=30?"text-amber-400":"text-emerald-400";
const fmt = (iso:string|null) => iso ? new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"}) : "—";
const ANOMALY_TYPES = ["after_hours_access","unusual_volume_transfer","privilege_abuse","geographic_anomaly","dormant_account_activity","mass_download","sensitive_data_access","unusual_login_time","multiple_failed_logins","lateral_movement","account_sharing","policy_bypass"];
const CHANNELS = ["web","email","usb","cloud_sync","printer","airdrop","vpn"];
const SENSITIVITIES = ["public","internal","confidential","restricted","top_secret"];
const CASE_STATUSES = ["open","active","closed_substantiated","closed_unsubstantiated","escalated_hr"];
const TABS = ["users","anomalies","cases","exfil","risk-factors"] as const;

export default function InsiderThreatAnomalyPlatform() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [users, setUsers] = useState<IapUser[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [exfil, setExfil] = useState<ExfilEvent[]>([]);
  const [riskFactors, setRiskFactors] = useState<RiskFactor[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<typeof TABS[number]>("users");

  const [anomForm, setAnomForm] = useState({ user_id:"", anomaly_type:"after_hours_access", description:"", score:"50", severity:"medium" });
  const [caseForm, setCaseForm] = useState({ user_id:"", title:"", summary:"", investigator:"", risk_at_open:"50" });
  const [exfilForm, setExfilForm] = useState({ user_id:"", data_type:"", volume_mb:"", destination:"", channel:"usb", sensitivity:"confidential" });

  const load = useCallback(async () => {
    try {
      const [sd,ud,ad,cd,ed,rfd] = await Promise.all([
        fetch(`${BASE}/iap/stats`).then(r=>r.json()),
        fetch(`${BASE}/iap/users`).then(r=>r.json()),
        fetch(`${BASE}/iap/anomalies`).then(r=>r.json()),
        fetch(`${BASE}/iap/cases`).then(r=>r.json()),
        fetch(`${BASE}/iap/exfil`).then(r=>r.json()),
        fetch(`${BASE}/iap/risk-factors`).then(r=>r.json()),
      ]);
      setStats(sd as Stats); setUsers((ud.users??[]) as IapUser[]);
      setAnomalies((ad.anomalies??[]) as Anomaly[]); setCases((cd.cases??[]) as Case[]);
      setExfil((ed.events??[]) as ExfilEvent[]); setRiskFactors((rfd.factors??[]) as RiskFactor[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggleWatchlist = async (id:string, on:boolean) => {
    await fetch(`${BASE}/iap/users/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({on_watchlist:on}) });
    await load();
  };
  const addAnomaly = async () => {
    if (!anomForm.anomaly_type) return;
    await fetch(`${BASE}/iap/anomalies`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...anomForm,score:Number(anomForm.score),user_id:anomForm.user_id||null}) });
    setAnomForm(p=>({...p,description:"",user_id:""})); await load();
  };
  const dismissAnomaly = async (id:string) => {
    await fetch(`${BASE}/iap/anomalies/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"dismissed"}) });
    await load();
  };
  const escalateAnomaly = async (id:string) => {
    await fetch(`${BASE}/iap/anomalies/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"escalated"}) });
    await load();
  };
  const openCase = async () => {
    if (!caseForm.title) return;
    await fetch(`${BASE}/iap/cases`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...caseForm,risk_at_open:Number(caseForm.risk_at_open),user_id:caseForm.user_id||null}) });
    setCaseForm(p=>({...p,title:"",summary:"",investigator:""})); await load();
  };
  const closeCase = async (id:string, verdict:"closed_substantiated"|"closed_unsubstantiated") => {
    await fetch(`${BASE}/iap/cases/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:verdict}) });
    await load();
  };
  const logExfil = async () => {
    if (!exfilForm.channel) return;
    await fetch(`${BASE}/iap/exfil`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...exfilForm,volume_mb:exfilForm.volume_mb?Number(exfilForm.volume_mb):null,user_id:exfilForm.user_id||null}) });
    setExfilForm(p=>({...p,data_type:"",volume_mb:"",destination:""})); await load();
  };

  const sensSev: Record<string,string> = { public:"text-white/10",internal:"text-white/20",confidential:"text-amber-400/50",restricted:"text-orange-400",top_secret:"text-red-400" };

  return (
    <>
      <SiteMeta title="Insider Threat & Anomaly Platform · GP" description="FAM-IAP — NIST SP 800-53 SI-4 + CISA Insider Threat Mitigation: UBA, anomaly scoring, case management, exfiltration monitor, risk factors." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-IAP · GP-#2805–#2814 · GP-NP-187</p>
          <h1 className="text-2xl font-bold">Insider Threat & Anomaly Platform</h1>
          <p className="text-white/40 text-sm mt-1">NIST SP 800-53 SI-4 · CISA Insider Threat Mitigation · CDSE DSS Insider Program · ISO 27001 A.7 · UBA · Anomaly scoring · Case management · Exfiltration monitor · High-risk watchlist</p>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-amber-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading insider threat posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-11 gap-2 mb-8">
                {[
                  { label:"Users",         value:stats.total_users,        color:"text-white/30" },
                  { label:"On Watchlist",  value:stats.watchlist_users,    color:stats.watchlist_users>0?"text-orange-400":"text-emerald-400" },
                  { label:"High Risk",     value:stats.high_risk_users,    color:stats.high_risk_users>0?"text-red-400":"text-emerald-400" },
                  { label:"Active Cases",  value:stats.active_cases,       color:stats.active_cases>0?"text-amber-400":"text-white/15" },
                  { label:"Avg Risk",      value:stats.avg_user_risk,      color:riskColor(stats.avg_user_risk) },
                  { label:"Open Anomalies",value:stats.open_anomalies,     color:stats.open_anomalies>0?"text-red-400":"text-emerald-400" },
                  { label:"Crit Anomalies",value:stats.critical_anomalies, color:stats.critical_anomalies>0?"text-red-400":"text-emerald-400" },
                  { label:"Open Cases",    value:stats.open_cases,         color:stats.open_cases>0?"text-amber-400":"text-emerald-400" },
                  { label:"Exfil Events",  value:stats.exfil_events,       color:"text-orange-400/50" },
                  { label:"High-Risk Exfil",value:stats.high_risk_exfil,   color:stats.high_risk_exfil>0?"text-red-400":"text-emerald-400" },
                  { label:"Anomaly Types", value:stats.anomaly_types,      color:"text-white/10" },
                ].map(s=>(
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[8px] text-white/15 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}
            {stats && (stats.watchlist_users > 0 || stats.critical_anomalies > 0) && (
              <div className="border border-amber-500/25 bg-amber-500/5 rounded-xl p-3 mb-5">
                <p className="text-xs font-bold text-amber-400">⚠ Insider risk elevated:
                  {stats.watchlist_users > 0 && ` ${stats.watchlist_users} watchlisted user(s)`}
                  {stats.critical_anomalies > 0 && ` · ${stats.critical_anomalies} critical anomaly(ies)`}
                </p>
              </div>
            )}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t=>(
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-amber-400 text-amber-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t.replace("-"," ")}</button>
              ))}
            </div>

            {/* Users */}
            {tab==="users" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPA · UBA User Registry — {users.length} users ({users.filter(u=>u.on_watchlist).length} watchlisted)</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {users.map(u=>(
                    <div key={u.user_id} className={`border rounded-xl p-4 ${u.on_watchlist?"border-orange-500/25":u.risk_score>=60?"border-red-500/15":"border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <div className="flex-1">
                          <p className="text-xs font-bold text-white/60">{u.display_name ?? u.email}</p>
                          <div className="flex gap-2 text-[8px] font-mono text-white/15">
                            <span>{u.department}</span>
                            <span>{u.role}</span>
                            {u.peer_group && <span>{u.peer_group}</span>}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span className={`text-[9px] font-bold font-mono ${riskColor(u.risk_score)}`}>Risk {u.risk_score}</span>
                          {u.active_case && <span className="text-[8px] font-mono text-amber-400/50 border border-amber-500/15 px-1 rounded">CASE OPEN</span>}
                        </div>
                      </div>
                      <div className="mt-2 bg-white/5 rounded-full h-1 mb-2">
                        <div className="h-1 rounded-full transition-all" style={{width:`${u.risk_score}%`,backgroundColor:u.risk_score>=70?"#f87171":u.risk_score>=50?"#f97316":"#fbbf24"}} />
                      </div>
                      <button onClick={()=>toggleWatchlist(u.user_id,!u.on_watchlist)}
                        className={`text-[7px] font-mono border px-2 py-0.5 rounded transition-all ${u.on_watchlist?"border-emerald-500/15 text-emerald-400/40 hover:bg-emerald-500/8":"border-orange-500/15 text-orange-400/40 hover:bg-orange-500/8"}`}>
                        {u.on_watchlist?"Remove from watchlist":"Add to watchlist"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Anomalies */}
            {tab==="anomalies" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPB · Anomaly Queue — {anomalies.length} anomalies ({anomalies.filter(a=>a.status==="open").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Anomaly (IAPB) — Auto-severity, CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={anomForm.user_id} onChange={e=>setAnomForm(p=>({...p,user_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">User (optional)</option>
                      {users.map(u=><option key={u.user_id} value={u.user_id}>{u.display_name??u.email}</option>)}
                    </select>
                    <select value={anomForm.anomaly_type} onChange={e=>setAnomForm(p=>({...p,anomaly_type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ANOMALY_TYPES.map(t=><option key={t} value={t}>{t.replace(/_/g," ")}</option>)}
                    </select>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-white/30 font-mono">Score:</span>
                      <input type="range" min={0} max={100} value={Number(anomForm.score)} onChange={e=>setAnomForm(p=>({...p,score:e.target.value}))} className="flex-1 accent-amber-400" />
                      <span className={`text-xs font-mono ${riskColor(Number(anomForm.score))}`}>{anomForm.score}</span>
                    </div>
                    <input type="text" value={anomForm.description} onChange={e=>setAnomForm(p=>({...p,description:e.target.value}))}
                      placeholder="Description" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-400" />
                  </div>
                  <button onClick={addAnomaly}
                    className="py-2 px-5 bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-mono rounded-lg hover:bg-amber-500/15 transition-all">
                    Log Anomaly (IAPB) — Auto-severity + user risk bump, CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {anomalies.map(a=>(
                    <div key={a.anomaly_id} className={`border rounded-xl p-3 flex items-start gap-3 ${a.status==="open"?SEV_STYLE[a.severity]?.split(" ")[1]??"":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[a.severity]}`}>{a.severity}</span>
                          <span className="text-[9px] font-mono text-white/20">{a.anomaly_type.replace(/_/g," ")}</span>
                          {a.email && <span className="text-[9px] font-mono text-white/10">{a.email}</span>}
                          <span className={`text-[9px] font-bold font-mono ml-auto ${riskColor(a.score)}`}>{a.score}</span>
                        </div>
                        {a.description && <p className="text-xs text-white/50">{a.description}</p>}
                        <p className="text-[8px] font-mono text-white/10">{fmt(a.detected_at)}</p>
                      </div>
                      {a.status==="open" && (
                        <div className="flex gap-1 shrink-0">
                          <button onClick={()=>escalateAnomaly(a.anomaly_id)}
                            className="text-[7px] font-mono border border-amber-500/15 text-amber-400/40 px-1.5 py-0.5 rounded hover:bg-amber-500/8 transition-all">Escalate</button>
                          <button onClick={()=>dismissAnomaly(a.anomaly_id)}
                            className="text-[7px] font-mono border border-white/10 text-white/20 px-1.5 py-0.5 rounded hover:bg-white/5 transition-all">Dismiss</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {anomalies.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No anomalies. Log one above.</div>}
                </div>
              </div>
            )}

            {/* Cases */}
            {tab==="cases" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPC · Case Management — {cases.length} cases ({cases.filter(c=>c.status==="open"||c.status==="active").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Open Case (IAPC) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={caseForm.user_id} onChange={e=>setCaseForm(p=>({...p,user_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Subject user (optional)</option>
                      {users.map(u=><option key={u.user_id} value={u.user_id}>{u.display_name??u.email}</option>)}
                    </select>
                    <input type="text" value={caseForm.investigator} onChange={e=>setCaseForm(p=>({...p,investigator:e.target.value}))}
                      placeholder="Investigator name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={caseForm.title} onChange={e=>setCaseForm(p=>({...p,title:e.target.value}))}
                      placeholder="Case title" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-400" />
                    <input type="text" value={caseForm.summary} onChange={e=>setCaseForm(p=>({...p,summary:e.target.value}))}
                      placeholder="Summary" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <div className="flex items-center gap-2 col-span-full">
                      <span className="text-xs text-white/30 font-mono">Risk at open:</span>
                      <input type="range" min={0} max={100} value={Number(caseForm.risk_at_open)} onChange={e=>setCaseForm(p=>({...p,risk_at_open:e.target.value}))} className="flex-1 accent-amber-400" />
                      <span className={`text-xs font-mono ${riskColor(Number(caseForm.risk_at_open))}`}>{caseForm.risk_at_open}</span>
                    </div>
                  </div>
                  <button onClick={openCase} disabled={!caseForm.title}
                    className="py-2 px-5 bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-mono rounded-lg hover:bg-amber-500/15 transition-all disabled:opacity-50">
                    Open Case (IAPC) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {cases.map(c=>(
                    <div key={c.case_id} className={`border rounded-xl p-4 ${c.status==="open"||c.status==="active"?"border-amber-500/15":"border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <p className="text-xs font-bold text-white/60 flex-1">{c.title}</p>
                        <span className={`text-[9px] font-mono ${c.status.startsWith("closed_subst")?"text-red-400":c.status.startsWith("closed_u")?"text-emerald-400":c.status==="escalated_hr"?"text-orange-400":"text-amber-400/60"}`}>{c.status.replace(/_/g," ")}</span>
                      </div>
                      <div className="flex gap-3 text-[8px] font-mono text-white/15">
                        {c.email && <span>{c.email}</span>}
                        {c.investigator && <span>Inv: {c.investigator}</span>}
                        <span className={riskColor(c.risk_at_open)}>Risk@open: {c.risk_at_open}</span>
                        <span className="ml-auto">{fmt(c.opened_at)}</span>
                      </div>
                      {(c.status==="open"||c.status==="active") && (
                        <div className="flex gap-2 mt-2">
                          <button onClick={()=>closeCase(c.case_id,"closed_substantiated")}
                            className="text-[7px] font-mono border border-red-500/15 text-red-400/40 px-2 py-0.5 rounded hover:bg-red-500/8 transition-all">Substantiated</button>
                          <button onClick={()=>closeCase(c.case_id,"closed_unsubstantiated")}
                            className="text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-2 py-0.5 rounded hover:bg-emerald-500/8 transition-all">Unsubstantiated</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {cases.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No cases. Open one above.</div>}
                </div>
              </div>
            )}

            {/* Exfil */}
            {tab==="exfil" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPD · Exfiltration Monitor — {exfil.length} events ({exfil.filter(e=>e.score>=70).length} high-risk)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Exfil Event (IAPD) — Auto-scored, CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <select value={exfilForm.user_id} onChange={e=>setExfilForm(p=>({...p,user_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">User (optional)</option>
                      {users.map(u=><option key={u.user_id} value={u.user_id}>{u.display_name??u.email}</option>)}
                    </select>
                    <select value={exfilForm.channel} onChange={e=>setExfilForm(p=>({...p,channel:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CHANNELS.map(c=><option key={c} value={c}>{c.replace("_"," ")}</option>)}
                    </select>
                    <select value={exfilForm.sensitivity} onChange={e=>setExfilForm(p=>({...p,sensitivity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {SENSITIVITIES.map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={exfilForm.data_type} onChange={e=>setExfilForm(p=>({...p,data_type:e.target.value}))}
                      placeholder="Data type (e.g. PII, ITAR, Source Code)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="number" value={exfilForm.volume_mb} onChange={e=>setExfilForm(p=>({...p,volume_mb:e.target.value}))}
                      placeholder="Volume (MB)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={exfilForm.destination} onChange={e=>setExfilForm(p=>({...p,destination:e.target.value}))}
                      placeholder="Destination (e.g. dropbox.com)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={logExfil}
                    className="py-2 px-5 bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-mono rounded-lg hover:bg-amber-500/15 transition-all">
                    Log Exfil Event (IAPD) — Sensitivity × Volume scoring, CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-1.5">
                  {exfil.map(e=>(
                    <div key={e.exfil_id} className={`border rounded-xl p-3 flex items-center gap-3 ${e.score>=70?"border-red-500/15":"border-white/8"}`}>
                      <span className={`text-[9px] font-mono shrink-0 ${CHAN_COLOR[e.channel]??""}`}>{e.channel.replace("_"," ")}</span>
                      {e.email && <span className="text-xs font-mono text-white/30 shrink-0">{e.email}</span>}
                      {e.data_type && <span className="text-[9px] font-mono text-white/20">{e.data_type}</span>}
                      {e.volume_mb && <span className="text-[9px] font-mono text-white/15">{Number(e.volume_mb).toFixed(1)} MB</span>}
                      <span className={`text-[9px] font-mono shrink-0 ${sensSev[e.sensitivity]??""}`}>{e.sensitivity}</span>
                      <span className={`text-[9px] font-bold font-mono ml-auto shrink-0 ${riskColor(e.score)}`}>{e.score}</span>
                      <span className="text-[8px] font-mono text-white/10 shrink-0">{fmt(e.occurred_at)}</span>
                    </div>
                  ))}
                  {exfil.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No exfil events. Log one above.</div>}
                </div>
              </div>
            )}

            {/* Risk Factors */}
            {tab==="risk-factors" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPE · Risk Factor Catalog — {riskFactors.length} factors</p>
                <div className="space-y-2">
                  {riskFactors.map((f,i)=>(
                    <div key={i} className="border border-white/8 rounded-xl p-3 flex items-center gap-3">
                      <p className="text-xs text-white/50 flex-1">{f.factor}</p>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="w-20 bg-white/5 rounded-full h-1">
                          <div className="h-1 rounded-full bg-amber-400/40" style={{width:`${(f.weight/30)*100}%`}} />
                        </div>
                        <span className={`text-[9px] font-bold font-mono ${riskColor(f.weight*3)}`}>+{f.weight}</span>
                      </div>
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
