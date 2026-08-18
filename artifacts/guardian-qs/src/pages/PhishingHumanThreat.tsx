/**
 * FAM-PHT — Phishing & Human Threat Engine Dashboard
 * GP-#2725–#2734 · GP-NP-179
 *
 * Phishing campaign simulator, click-rate tracker,
 * user risk scores, training completion, spearphish reporter,
 * insider threat signals, behavioral baseliner, awareness library.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { campaigns:number; avg_click_rate:number; total_sent:number; total_clicks:number; total_users:number; high_risk_users:number; avg_risk_score:number; training_records:number; training_passed:number; open_reports:number; open_signals:number; }
interface Template { id:string; name:string; category:string; complexity:string; lure:string; }
interface Campaign { campaign_id:string; name:string; category:string; complexity:string; status:string; click_rate_pct:number; report_rate_pct:number; sent_count:number; click_count:number; report_count:number; }
interface UserRisk { user_id:string; email:string; department:string|null; risk_score:number; click_count:number; report_count:number; training_complete:boolean; }
interface TrainingModule { id:string; title:string; duration_min:number; framework:string; passing_score:number; }
interface Report { report_id:string; attack_type:string; description:string; severity:string; status:string; reporter_email:string|null; reported_at:string; }
interface InsiderSignal { signal_id:string; email:string|null; signal_type:string; description:string|null; risk_delta:number; status:string; detected_at:string; }

const COMPLEXITY_COLOR: Record<string,string> = { low:"text-emerald-400/50",medium:"text-amber-400/60",high:"text-red-400/60" };
const STATUS_COLOR: Record<string,string> = { draft:"text-white/20",running:"text-amber-400",complete:"text-emerald-400",cancelled:"text-white/10" };
const REPORT_STATUS: Record<string,string> = { open:"text-red-400",investigating:"text-amber-400",confirmed:"text-orange-400",false_positive:"text-white/15",closed:"text-white/10" };
const SEV_COLOR: Record<string,string> = { low:"text-white/20",medium:"text-amber-400/60",high:"text-orange-400",critical:"text-red-400" };
const SIGNAL_STATUS: Record<string,string> = { open:"text-red-400",reviewing:"text-amber-400",escalated:"text-orange-400",dismissed:"text-white/10",resolved:"text-emerald-400" };
const riskColor = (s:number) => s>=70?"text-red-400":s>=50?"text-orange-400":s>=30?"text-amber-400":"text-emerald-400";
const fmt = (iso:string) => new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"});

const ATTACK_TYPES = ["phishing","spearphish","vishing","smishing","bec","whaling"];
const SIGNAL_TYPES = ["data_exfiltration_attempt","excessive_data_access","off_hours_access","privilege_escalation","policy_bypass_attempt","removable_media_usage","cloud_upload_spike","email_forwarding_external"];
const SEV = ["low","medium","high","critical"];

export default function PhishingHumanThreat() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [users, setUsers] = useState<UserRisk[]>([]);
  const [modules, setModules] = useState<TrainingModule[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [signals, setSignals] = useState<InsiderSignal[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"campaigns"|"users"|"reports"|"insider">("campaigns");

  const [campForm, setCampForm] = useState({ name:"", template_id:"", category:"credential", complexity:"medium", target_count:"" });
  const [campResult, setCampResult] = useState<string|null>(null);
  const [userForm, setUserForm] = useState({ email:"", department:"" });
  const [trainForm, setTrainForm] = useState({ user_id:"", module_id:"", score:"" });
  const [repForm, setRepForm] = useState({ attack_type:"phishing", description:"", severity:"medium", reporter_email:"" });
  const [repResult, setRepResult] = useState<string|null>(null);
  const [sigForm, setSigForm] = useState({ user_id:"", signal_type:"data_exfiltration_attempt", description:"" });

  const load = useCallback(async () => {
    try {
      const [sd,td,cd,ud,tr,rd,id] = await Promise.all([
        fetch(`${BASE}/pht/stats`).then(r=>r.json()),
        fetch(`${BASE}/pht/templates`).then(r=>r.json()),
        fetch(`${BASE}/pht/campaigns`).then(r=>r.json()),
        fetch(`${BASE}/pht/users`).then(r=>r.json()),
        fetch(`${BASE}/pht/training`).then(r=>r.json()),
        fetch(`${BASE}/pht/reports`).then(r=>r.json()),
        fetch(`${BASE}/pht/insider`).then(r=>r.json()),
      ]);
      setStats(sd as Stats);
      setTemplates((td.templates??[]) as Template[]);
      setCampaigns((cd.campaigns??[]) as Campaign[]);
      setUsers((ud.users??[]) as UserRisk[]);
      setModules((tr.modules??[]) as TrainingModule[]);
      setReports((rd.reports??[]) as Report[]);
      setSignals((id.signals??[]) as InsiderSignal[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const launchCampaign = async () => {
    if (!campForm.name) return;
    const r = await fetch(`${BASE}/pht/campaigns`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...campForm,target_count:campForm.target_count?Number(campForm.target_count):0,template_id:campForm.template_id||null}) }).then(d=>d.json()) as {campaign?:{campaign_id:string}};
    setCampResult(r.campaign?.campaign_id ?? null);
    setCampForm({ name:"", template_id:"", category:"credential", complexity:"medium", target_count:"" });
    await load();
  };
  const runCampaign = async (id:string) => {
    // Simulate a run: set 50 sent, random clicks
    const sent=50, clicks=Math.floor(Math.random()*25), reps=Math.floor(clicks/3);
    await fetch(`${BASE}/pht/campaigns/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({status:"complete",sent_count:sent,click_count:clicks,report_count:reps}) });
    await load();
  };
  const addUser = async () => {
    if (!userForm.email) return;
    await fetch(`${BASE}/pht/users`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(userForm) });
    setUserForm({ email:"", department:"" }); await load();
  };
  const assignTraining = async () => {
    if (!trainForm.user_id || !trainForm.module_id) return;
    await fetch(`${BASE}/pht/training`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...trainForm,score:trainForm.score?Number(trainForm.score):undefined}) });
    setTrainForm(p=>({...p,score:""})); await load();
  };
  const fileReport = async () => {
    if (!repForm.description) return;
    const r = await fetch(`${BASE}/pht/reports`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(repForm) }).then(d=>d.json()) as {report?:{report_id:string}};
    setRepResult(r.report?.report_id??null);
    setRepForm({ attack_type:"phishing", description:"", severity:"medium", reporter_email:"" }); await load();
  };
  const logSignal = async () => {
    if (!sigForm.signal_type) return;
    await fetch(`${BASE}/pht/insider`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...sigForm,user_id:sigForm.user_id||null}) });
    setSigForm(p=>({...p,description:""})); await load();
  };
  const clickUser = async (id:string) => {
    await fetch(`${BASE}/pht/users/${id}/click`,{ method:"POST" }); await load();
  };
  const reportUser = async (id:string) => {
    await fetch(`${BASE}/pht/users/${id}/report`,{ method:"POST" }); await load();
  };
  const closeReport = async (id:string) => {
    await fetch(`${BASE}/pht/reports/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"closed"}) });
    await load();
  };
  const dismissSignal = async (id:string) => {
    await fetch(`${BASE}/pht/insider/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"dismissed"}) });
    await load();
  };

  const TABS = ["campaigns","users","reports","insider"] as const;
  const COMP = ["low","medium","high"];
  const CATS = ["credential","cloud_bait","bec","hr_bait","smishing","spearphish","vishing"];

  return (
    <>
      <SiteMeta title="Phishing & Human Threat Engine · GP" description="FAM-PHT — NIST SP 800-50: Phishing campaigns, user risk scores, training completion, spearphish reports, insider threat signals, behavioral baseliner." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-PHT · GP-#2725–#2734 · GP-NP-179</p>
          <h1 className="text-2xl font-bold">Phishing & Human Threat Engine</h1>
          <p className="text-white/40 text-sm mt-1">NIST SP 800-50 · NIST SP 800-16 · CISA Phishing · FBI IC3 BEC · AT.2.058 CMMC · Phishing campaigns · User risk scores · Training tracker · Insider threat signals · Behavioral baseliner</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-red-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading human threat posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 mb-8">
                {[
                  { label:"Avg Click Rate",    value:`${stats.avg_click_rate}%`, color:stats.avg_click_rate>15?"text-red-400":stats.avg_click_rate>8?"text-orange-400":"text-emerald-400" },
                  { label:"High-Risk Users",   value:stats.high_risk_users,      color:stats.high_risk_users>0?"text-red-400":"text-emerald-400" },
                  { label:"Avg Risk Score",    value:stats.avg_risk_score,       color:riskColor(stats.avg_risk_score) },
                  { label:"Training Passed",   value:stats.training_passed,      color:"text-emerald-400" },
                  { label:"Open Reports",      value:stats.open_reports,         color:stats.open_reports>0?"text-orange-400":"text-emerald-400" },
                  { label:"Insider Signals",   value:stats.open_signals,         color:stats.open_signals>0?"text-red-400":"text-emerald-400" },
                  { label:"Campaigns",         value:stats.campaigns,            color:"text-white/30" },
                  { label:"Total Sent",        value:stats.total_sent,           color:"text-white/20" },
                  { label:"Total Clicks",      value:stats.total_clicks,         color:"text-orange-400/50" },
                  { label:"Total Users",       value:stats.total_users,          color:"text-white/30" },
                  { label:"Training Records",  value:stats.training_records,     color:"text-sky-400/50" },
                ].slice(0,6).map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-3 text-center">
                    <div className={`text-lg font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[8px] text-white/15 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            {signals.filter(s=>s.status==="open").length > 0 && (
              <div className="border border-red-500/30 bg-red-500/5 rounded-xl p-4 mb-5">
                <p className="text-xs font-bold text-red-400 mb-2">⚠ OPEN INSIDER THREAT SIGNALS</p>
                {signals.filter(s=>s.status==="open").map(s => (
                  <div key={s.signal_id} className="flex items-center gap-3 text-[10px]">
                    <span className="font-mono text-red-400/60">{s.signal_type.replace(/_/g," ")}</span>
                    {s.email && <span className="text-white/30">{s.email}</span>}
                    <span className="text-orange-400 font-mono ml-auto">+{s.risk_delta} risk</span>
                    <button onClick={()=>dismissSignal(s.signal_id)}
                      className="text-[8px] font-mono border border-white/8 text-white/20 px-2 py-0.5 rounded hover:text-white/40 transition-all">
                      Dismiss
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-red-400 text-red-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t.replace("_"," ")}</button>
              ))}
            </div>

            {/* Campaigns */}
            {tab==="campaigns" && (
              <div>
                <div className="mb-4">
                  <p className="text-sm text-white/40 mb-3">PHTA · Phishing Templates — {templates.length} available</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 mb-5">
                    {templates.map(t => (
                      <div key={t.id} className="border border-white/8 rounded-xl p-2.5 cursor-pointer hover:border-red-500/20 transition-all"
                        onClick={()=>setCampForm(p=>({...p,template_id:t.id,category:t.category,complexity:t.complexity}))}>
                        <div className="flex items-center gap-1 mb-1">
                          <span className={`text-[8px] font-mono ${COMPLEXITY_COLOR[t.complexity]}`}>{t.complexity}</span>
                        </div>
                        <p className="text-[9px] font-semibold text-white/50 leading-tight">{t.name}</p>
                        <p className="text-[7px] text-white/15 mt-0.5 leading-tight">{t.lure}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="text-sm text-white/40 mb-4">PHTA · Campaigns — {campaigns.length} total</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Launch Campaign (PHTA)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={campForm.name} onChange={e=>setCampForm(p=>({...p,name:e.target.value}))}
                      placeholder="Campaign name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <input type="number" value={campForm.target_count} onChange={e=>setCampForm(p=>({...p,target_count:e.target.value}))}
                      placeholder="Target recipient count" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={campForm.category} onChange={e=>setCampForm(p=>({...p,category:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CATS.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                    <select value={campForm.complexity} onChange={e=>setCampForm(p=>({...p,complexity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {COMP.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <button onClick={launchCampaign} disabled={!campForm.name}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/15 transition-all disabled:opacity-50">
                    Launch Campaign (PHTA) — NIST SP 800-50
                  </button>
                  {campResult && <p className="text-xs text-emerald-400 font-mono">{campResult}</p>}
                </div>
                <div className="space-y-2">
                  {campaigns.map(c => (
                    <div key={c.campaign_id} className="border border-white/8 rounded-xl p-4 flex items-start gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono ${STATUS_COLOR[c.status]}`}>{c.status}</span>
                          <span className={`text-[9px] font-mono ${COMPLEXITY_COLOR[c.complexity]}`}>{c.complexity}</span>
                          <span className="text-[9px] font-mono text-white/15">{c.category}</span>
                          {c.status==="complete" && (
                            <>
                              <span className={`text-[9px] font-bold font-mono ml-auto ${Number(c.click_rate_pct)>15?"text-red-400":Number(c.click_rate_pct)>8?"text-orange-400":"text-emerald-400"}`}>
                                {c.click_rate_pct}% click
                              </span>
                              <span className="text-[9px] font-mono text-emerald-400/40">{c.report_rate_pct}% report</span>
                            </>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-white/60">{c.name}</p>
                        {c.status==="complete" && <p className="text-[9px] font-mono text-white/15">{c.sent_count} sent · {c.click_count} clicks · {c.report_count} reports</p>}
                      </div>
                      {c.status==="draft" && (
                        <button onClick={()=>runCampaign(c.campaign_id)}
                          className="shrink-0 text-[8px] font-mono border border-amber-500/20 text-amber-400/50 px-2 py-1 rounded hover:bg-amber-500/10 transition-all">
                          Simulate Run
                        </button>
                      )}
                    </div>
                  ))}
                  {campaigns.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No campaigns. Launch one above.</div>}
                </div>
              </div>
            )}

            {/* Users */}
            {tab==="users" && (
              <div>
                <p className="text-sm text-white/40 mb-4">PHTB/PHTC · User Risk Profiles — {users.length} users</p>
                <div className="grid sm:grid-cols-2 gap-3 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Add User (PHTB)</p>
                    <input type="text" value={userForm.email} onChange={e=>setUserForm(p=>({...p,email:e.target.value}))}
                      placeholder="user@company.com" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <input type="text" value={userForm.department} onChange={e=>setUserForm(p=>({...p,department:e.target.value}))}
                      placeholder="Department (Finance, HR, IT…)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <button onClick={addUser} disabled={!userForm.email}
                      className="w-full py-2 px-4 bg-red-500/8 border border-red-500/20 text-red-400/70 text-xs font-mono rounded-lg hover:bg-red-500/12 transition-all disabled:opacity-50">
                      Add User
                    </button>
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Assign Training (PHTC)</p>
                    <select value={trainForm.user_id} onChange={e=>setTrainForm(p=>({...p,user_id:e.target.value}))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select user…</option>
                      {users.map(u=><option key={u.user_id} value={u.user_id}>{u.email}</option>)}
                    </select>
                    <select value={trainForm.module_id} onChange={e=>setTrainForm(p=>({...p,module_id:e.target.value}))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select module…</option>
                      {modules.map(m=><option key={m.id} value={m.id}>{m.title} (pass≥{m.passing_score})</option>)}
                    </select>
                    <input type="number" value={trainForm.score} onChange={e=>setTrainForm(p=>({...p,score:e.target.value}))}
                      placeholder="Score 0–100 (optional)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <button onClick={assignTraining} disabled={!trainForm.user_id || !trainForm.module_id}
                      className="w-full py-2 px-4 bg-sky-500/8 border border-sky-500/20 text-sky-400/60 text-xs font-mono rounded-lg hover:bg-sky-500/12 transition-all disabled:opacity-50">
                      Assign / Record Training
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  {users.map(u => (
                    <div key={u.user_id} className={`border rounded-xl p-3 flex items-center gap-3 ${u.risk_score>=70?"border-red-500/20":u.risk_score>=50?"border-orange-500/15":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          {u.department && <span className="text-[9px] font-mono text-white/15">{u.department}</span>}
                          {u.training_complete && <span className="text-[9px] font-mono text-emerald-400/40">✓ trained</span>}
                          <span className={`text-[9px] font-mono ml-auto ${riskColor(u.risk_score)}`}>Risk: {u.risk_score}</span>
                        </div>
                        <p className="text-xs font-mono text-white/50">{u.email}</p>
                        <p className="text-[9px] font-mono text-white/15">{u.click_count} clicks · {u.report_count} reports</p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button onClick={()=>clickUser(u.user_id)}
                          className="text-[7px] font-mono border border-red-500/15 text-red-400/40 px-1.5 py-0.5 rounded hover:bg-red-500/8 transition-all">
                          +click
                        </button>
                        <button onClick={()=>reportUser(u.user_id)}
                          className="text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-1.5 py-0.5 rounded hover:bg-emerald-500/8 transition-all">
                          +report
                        </button>
                      </div>
                    </div>
                  ))}
                  {users.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No users tracked. Add employees above.</div>}
                </div>
              </div>
            )}

            {/* Reports */}
            {tab==="reports" && (
              <div>
                <p className="text-sm text-white/40 mb-4">PHTD · Phishing/Attack Reports — {reports.length} reports ({reports.filter(r=>r.status==="open").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">File Report (PHTD) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={repForm.attack_type} onChange={e=>setRepForm(p=>({...p,attack_type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ATTACK_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                    </select>
                    <select value={repForm.severity} onChange={e=>setRepForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {SEV.map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={repForm.reporter_email} onChange={e=>setRepForm(p=>({...p,reporter_email:e.target.value}))}
                      placeholder="Reporter email (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <textarea value={repForm.description} onChange={e=>setRepForm(p=>({...p,description:e.target.value}))} rows={2}
                      placeholder="Describe the attack or suspicious activity" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={fileReport} disabled={!repForm.description}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/15 transition-all disabled:opacity-50">
                    File Report (PHTD) — CRTA-Sealed
                  </button>
                  {repResult && <p className="text-xs text-emerald-400 font-mono">{repResult}</p>}
                </div>
                <div className="space-y-2">
                  {reports.map(r => (
                    <div key={r.report_id} className={`border rounded-xl p-4 flex items-start gap-3 ${r.status==="open"?"border-red-500/20":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono ${REPORT_STATUS[r.status]}`}>{r.status}</span>
                          <span className={`text-[9px] font-mono ${SEV_COLOR[r.severity]}`}>{r.severity}</span>
                          <span className="text-[9px] font-mono text-indigo-400/40">{r.attack_type}</span>
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(r.reported_at)}</span>
                        </div>
                        <p className="text-xs text-white/50">{r.description}</p>
                        {r.reporter_email && <p className="text-[9px] font-mono text-white/15 mt-0.5">Reporter: {r.reporter_email}</p>}
                      </div>
                      {r.status==="open" && (
                        <button onClick={()=>closeReport(r.report_id)}
                          className="shrink-0 text-[8px] font-mono border border-white/8 text-white/20 px-2 py-1 rounded hover:text-white/40 transition-all">
                          Close
                        </button>
                      )}
                    </div>
                  ))}
                  {reports.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No attack reports filed.</div>}
                </div>
              </div>
            )}

            {/* Insider Threat */}
            {tab==="insider" && (
              <div>
                <p className="text-sm text-white/40 mb-4">PHTE · Insider Threat Signals — {signals.length} signals ({signals.filter(s=>s.status==="open").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Insider Signal (PHTE) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={sigForm.user_id} onChange={e=>setSigForm(p=>({...p,user_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select user (or unknown)</option>
                      {users.map(u=><option key={u.user_id} value={u.user_id}>{u.email}</option>)}
                    </select>
                    <select value={sigForm.signal_type} onChange={e=>setSigForm(p=>({...p,signal_type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {SIGNAL_TYPES.map(t=><option key={t} value={t}>{t.replace(/_/g," ")}</option>)}
                    </select>
                    <textarea value={sigForm.description} onChange={e=>setSigForm(p=>({...p,description:e.target.value}))} rows={2}
                      placeholder="Signal description / evidence" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={logSignal}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/15 transition-all">
                    Log Signal (PHTE) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {signals.map(s => (
                    <div key={s.signal_id} className={`border rounded-xl p-4 flex items-start gap-3 ${s.status==="open"?"border-red-500/20":s.status==="escalated"?"border-orange-500/20":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono ${SIGNAL_STATUS[s.status]}`}>{s.status}</span>
                          <span className="text-[9px] font-mono text-orange-400/40">+{s.risk_delta} risk</span>
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(s.detected_at)}</span>
                        </div>
                        <p className="text-xs font-mono text-white/50">{s.signal_type.replace(/_/g," ")}</p>
                        {s.email && <p className="text-[9px] font-mono text-white/20">{s.email}</p>}
                        {s.description && <p className="text-[9px] text-white/25 mt-0.5">{s.description}</p>}
                      </div>
                      {s.status==="open" && (
                        <button onClick={()=>dismissSignal(s.signal_id)}
                          className="shrink-0 text-[8px] font-mono border border-white/8 text-white/20 px-2 py-1 rounded hover:text-white/40 transition-all">
                          Dismiss
                        </button>
                      )}
                    </div>
                  ))}
                  {signals.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No insider threat signals detected.</div>}
                </div>
              </div>
            )}

            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-PHT Invention Manifest · GP-NP-179</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["PHTA","GP-#2725","Phishing Campaign Simulator — 10 templates, complexity tiers, click/report rates"],
                  ["PHTB","GP-#2726","User Risk Score Engine — per-user click/report history, score 0–100"],
                  ["PHTC","GP-#2727","Training Completion Tracker — 6 modules, pass/fail, risk adjustment"],
                  ["PHTD","GP-#2728","Spearphish/Vishing Reporter — CRTA-sealed incident intake form"],
                  ["PHTE","GP-#2729","Insider Threat Signal Detector — 8 behavioral signal types, risk elevation"],
                  ["PHTF","GP-#2730","Human Risk Stats Engine — click rates, high-risk users, training rates"],
                  ["PHTG","GP-#2731","Human Risk Evidence Bundle — CRTA-sealed NIST 800-50 pack"],
                  ["PHTH","GP-#2732","Awareness Content Library — phishing awareness articles, video links"],
                  ["PHTI","GP-#2733","Behavioral Baseliner — per-user normal vs anomalous click pattern"],
                  ["PHTJ","GP-#2734","Smishing/Vishing Tracker — mobile-channel attack campaign monitor"],
                ].map(([id,gp,desc]) => (
                  <div key={`${id}${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-red-400/60 w-10 shrink-0">{id}</span>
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
