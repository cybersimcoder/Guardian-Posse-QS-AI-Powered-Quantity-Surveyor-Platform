/**
 * FAM-DLP — Data Loss Prevention Engine Dashboard
 * GP-#2745–#2754 · GP-NP-181
 *
 * Policy catalog, alert intake, remediation tracker, stats engine.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_policies:number; enabled_policies:number; critical_policies:number; total_hits:number; total_alerts:number; open_alerts:number; false_positives:number; critical_alerts:number; remediations:number; }
interface Policy { policy_id:string; name:string; pattern?: string; severity:string; channel:string; enabled:boolean; hit_count:number; }
interface Alert { alert_id:string; policy_name:string|null; channel:string; user_email:string|null; destination:string|null; content_snippet:string|null; severity:string; status:string; detected_at:string; }
interface Remediation { rem_id:string; alert_id:string; action:string; notes:string|null; performed_by:string|null; user_email:string|null; channel:string|null; performed_at:string; }

const SEV_STYLE: Record<string,string> = { critical:"text-red-400 border-red-500/20", high:"text-orange-400 border-orange-500/15", medium:"text-amber-400/60 border-amber-500/10", low:"text-white/20 border-white/8" };
const STATUS_COLOR: Record<string,string> = { open:"text-red-400",reviewing:"text-amber-400",blocked:"text-emerald-400",allowed:"text-white/20",false_positive:"text-white/15",escalated:"text-orange-400" };
const CHANNEL_COLOR: Record<string,string> = { email:"text-indigo-400/60",cloud:"text-sky-400/60",endpoint:"text-amber-400/40",web:"text-emerald-400/40",print:"text-white/20",usb:"text-orange-400/40" };
const fmt = (iso:string) => new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"});
const CHANNELS = ["email","cloud","endpoint","web","print","usb","all"];
const SEVERITIES = ["low","medium","high","critical"];
const REM_ACTIONS = ["block_and_quarantine","warn_user","notify_security","delete_content","revoke_access","manager_notify"];

export default function DataLossPreventionEngine() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [remediations, setRemediations] = useState<Remediation[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"policies"|"alerts"|"remediation">("policies");

  const [polForm, setPolForm] = useState({ name:"", severity:"high", pattern:"", channel:"all" });
  const [alertForm, setAlertForm] = useState({ policy_id:"", channel:"email", user_email:"", destination:"", content_snippet:"" });
  const [remForm, setRemForm] = useState({ alert_id:"", action:"block_and_quarantine", notes:"", performed_by:"" });
  const [alertResult, setAlertResult] = useState<string|null>(null);

  const load = useCallback(async () => {
    try {
      const [sd,pd,ad,rd] = await Promise.all([
        fetch(`${BASE}/dlp/stats`).then(r=>r.json()),
        fetch(`${BASE}/dlp/policies`).then(r=>r.json()),
        fetch(`${BASE}/dlp/alerts`).then(r=>r.json()),
        fetch(`${BASE}/dlp/remediation`).then(r=>r.json()),
      ]);
      setStats(sd as Stats);
      setPolicies((pd.policies??[]) as Policy[]);
      setAlerts((ad.alerts??[]) as Alert[]);
      setRemediations((rd.records??[]) as Remediation[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const addPolicy = async () => {
    if (!polForm.name || !polForm.pattern) return;
    await fetch(`${BASE}/dlp/policies`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(polForm) });
    setPolForm({ name:"", severity:"high", pattern:"", channel:"all" }); await load();
  };
  const togglePolicy = async (id:string, enabled:boolean) => {
    await fetch(`${BASE}/dlp/policies/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({enabled}) });
    await load();
  };
  const addAlert = async () => {
    if (!alertForm.channel) return;
    const r = await fetch(`${BASE}/dlp/alerts`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...alertForm,policy_id:alertForm.policy_id||null}) }).then(d=>d.json()) as {alert?:{alert_id:string}};
    setAlertResult(r.alert?.alert_id??null); await load();
  };
  const updateAlert = async (id:string, status:string) => {
    await fetch(`${BASE}/dlp/alerts/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status}) });
    await load();
  };
  const addRemediation = async () => {
    if (!remForm.alert_id || !remForm.action) return;
    await fetch(`${BASE}/dlp/remediation`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(remForm) });
    setRemForm(p=>({...p,alert_id:"",notes:""})); await load();
  };

  const TABS = ["policies","alerts","remediation"] as const;

  return (
    <>
      <SiteMeta title="Data Loss Prevention Engine · GP" description="FAM-DLP — NIST SP 800-53 SC-28 + PCI DSS + HIPAA + ITAR: 12 DLP policies, alert intake, remediation tracker, false-positive feedback." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-DLP · GP-#2745–#2754 · GP-NP-181</p>
          <h1 className="text-2xl font-bold">Data Loss Prevention Engine</h1>
          <p className="text-white/40 text-sm mt-1">NIST SP 800-53 SC-28 · PCI DSS 12.5 · HIPAA Security Rule · ITAR · EO 14028 · Policy engine (12 seeded) · Alert queue · Remediation tracker · False-positive feedback · Sensitive data catalog</p>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-purple-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading DLP posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 mb-8">
                {[
                  { label:"Policies",       value:stats.total_policies,    color:"text-white/30" },
                  { label:"Enabled",        value:stats.enabled_policies,  color:"text-emerald-400" },
                  { label:"Crit. Policies", value:stats.critical_policies, color:"text-red-400/60" },
                  { label:"Total Hits",     value:stats.total_hits,        color:"text-orange-400/60" },
                  { label:"Total Alerts",   value:stats.total_alerts,      color:"text-white/20" },
                  { label:"Open Alerts",    value:stats.open_alerts,       color:stats.open_alerts>0?"text-red-400":"text-emerald-400" },
                  { label:"Crit. Alerts",   value:stats.critical_alerts,   color:stats.critical_alerts>0?"text-red-400":"text-emerald-400" },
                  { label:"False Pos.",     value:stats.false_positives,   color:"text-white/15" },
                  { label:"Remediations",   value:stats.remediations,      color:"text-emerald-400/50" },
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
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-purple-400 text-purple-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t}</button>
              ))}
            </div>

            {/* Policies */}
            {tab==="policies" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DLPA · Policy Catalog — {policies.length} policies ({policies.filter(p=>p.enabled).length} enabled)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Add DLP Policy (DLPA)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={polForm.name} onChange={e=>setPolForm(p=>({...p,name:e.target.value}))}
                      placeholder="Policy name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-400" />
                    <select value={polForm.severity} onChange={e=>setPolForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {SEVERITIES.map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={polForm.pattern} onChange={e=>setPolForm(p=>({...p,pattern:e.target.value}))}
                      placeholder="Regex pattern or keyword" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={polForm.channel} onChange={e=>setPolForm(p=>({...p,channel:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CHANNELS.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <button onClick={addPolicy} disabled={!polForm.name||!polForm.pattern}
                    className="py-2 px-5 bg-purple-500/10 border border-purple-500/25 text-purple-400 text-xs font-mono rounded-lg hover:bg-purple-500/15 transition-all disabled:opacity-50">
                    Add DLP Policy (DLPA) — NIST SC-28
                  </button>
                </div>
                <div className="space-y-2">
                  {policies.map(p=>(
                    <div key={p.policy_id} className={`border rounded-xl p-4 flex items-start gap-3 ${!p.enabled?"opacity-40":""}${SEV_STYLE[p.severity]?.split(" ")[1]?" "+SEV_STYLE[p.severity].split(" ")[1]:""}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[p.severity]}`}>{p.severity}</span>
                          <span className="text-[9px] font-mono text-white/15 flex flex-wrap gap-1">
                            {p.channel.split(",").map(c=><span key={c} className={`${CHANNEL_COLOR[c.trim()]??""}`}>{c.trim()}</span>)}
                          </span>
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{p.hit_count} hits</span>
                        </div>
                        <p className="text-xs font-semibold text-white/60">{p.name}</p>
                        <p className="text-[8px] font-mono text-white/10 mt-0.5 truncate">{p.pattern}</p>
                      </div>
                      <button onClick={()=>togglePolicy(p.policy_id,!p.enabled)}
                        className={`shrink-0 text-[7px] font-mono border px-2 py-0.5 rounded transition-all ${p.enabled?"border-red-500/15 text-red-400/40 hover:bg-red-500/8":"border-emerald-500/15 text-emerald-400/40 hover:bg-emerald-500/8"}`}>
                        {p.enabled?"Disable":"Enable"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Alerts */}
            {tab==="alerts" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DLPB · Alert Queue — {alerts.length} alerts ({alerts.filter(a=>a.status==="open").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Simulate DLP Alert (DLPB) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={alertForm.policy_id} onChange={e=>setAlertForm(p=>({...p,policy_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">No policy (raw alert)</option>
                      {policies.map(p=><option key={p.policy_id} value={p.policy_id}>{p.name}</option>)}
                    </select>
                    <select value={alertForm.channel} onChange={e=>setAlertForm(p=>({...p,channel:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CHANNELS.filter(c=>c!=="all").map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                    <input type="text" value={alertForm.user_email} onChange={e=>setAlertForm(p=>({...p,user_email:e.target.value}))}
                      placeholder="User email (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={alertForm.destination} onChange={e=>setAlertForm(p=>({...p,destination:e.target.value}))}
                      placeholder="Destination (external@mail.com, S3 bucket…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={alertForm.content_snippet} onChange={e=>setAlertForm(p=>({...p,content_snippet:e.target.value}))}
                      placeholder="Content snippet (will be truncated to 200 chars)" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-400" />
                  </div>
                  <button onClick={addAlert}
                    className="py-2 px-5 bg-purple-500/10 border border-purple-500/25 text-purple-400 text-xs font-mono rounded-lg hover:bg-purple-500/15 transition-all">
                    Simulate DLP Alert (DLPB) — CRTA-Sealed
                  </button>
                  {alertResult && <p className="text-xs text-emerald-400 font-mono">{alertResult}</p>}
                </div>
                <div className="space-y-2">
                  {alerts.map(a=>(
                    <div key={a.alert_id} className={`border rounded-xl p-4 flex items-start gap-3 ${a.status==="open"?SEV_STYLE[a.severity]?.split(" ")[1]??"border-white/8":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[a.severity]}`}>{a.severity}</span>
                          <span className={`text-[9px] font-mono ${CHANNEL_COLOR[a.channel]}`}>{a.channel}</span>
                          <span className={`text-[9px] font-mono ${STATUS_COLOR[a.status]}`}>{a.status}</span>
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(a.detected_at)}</span>
                        </div>
                        {a.policy_name && <p className="text-[9px] font-mono text-white/30">{a.policy_name}</p>}
                        {a.user_email && <p className="text-[9px] font-mono text-white/20">{a.user_email} → {a.destination}</p>}
                        {a.content_snippet && <p className="text-[8px] font-mono text-white/10 mt-0.5 truncate">{a.content_snippet}</p>}
                      </div>
                      {a.status==="open" && (
                        <div className="flex flex-col gap-1 shrink-0">
                          <button onClick={()=>updateAlert(a.alert_id,"blocked")}
                            className="text-[7px] font-mono border border-red-500/15 text-red-400/40 px-1.5 py-0.5 rounded hover:bg-red-500/8 transition-all">Block</button>
                          <button onClick={()=>updateAlert(a.alert_id,"false_positive")}
                            className="text-[7px] font-mono border border-white/8 text-white/15 px-1.5 py-0.5 rounded hover:text-white/30 transition-all">FP</button>
                        </div>
                      )}
                    </div>
                  ))}
                  {alerts.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No DLP alerts. Simulate one above.</div>}
                </div>
              </div>
            )}

            {/* Remediation */}
            {tab==="remediation" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DLPC · Remediation Tracker — {remediations.length} actions</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Add Remediation Action (DLPC) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={remForm.alert_id} onChange={e=>setRemForm(p=>({...p,alert_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select alert…</option>
                      {alerts.filter(a=>a.status==="open").map(a=><option key={a.alert_id} value={a.alert_id}>{a.alert_id} [{a.channel}]</option>)}
                    </select>
                    <select value={remForm.action} onChange={e=>setRemForm(p=>({...p,action:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {REM_ACTIONS.map(a=><option key={a} value={a}>{a.replace(/_/g," ")}</option>)}
                    </select>
                    <input type="text" value={remForm.performed_by} onChange={e=>setRemForm(p=>({...p,performed_by:e.target.value}))}
                      placeholder="Analyst name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={remForm.notes} onChange={e=>setRemForm(p=>({...p,notes:e.target.value}))}
                      placeholder="Notes" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addRemediation} disabled={!remForm.alert_id||!remForm.action}
                    className="py-2 px-5 bg-purple-500/10 border border-purple-500/25 text-purple-400 text-xs font-mono rounded-lg hover:bg-purple-500/15 transition-all disabled:opacity-50">
                    Add Remediation (DLPC) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {remediations.map(r=>(
                    <div key={r.rem_id} className="border border-white/8 rounded-xl p-3 flex items-start gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[9px] font-mono text-emerald-400/50">{r.action.replace(/_/g," ")}</span>
                          {r.performed_by && <span className="text-[9px] font-mono text-white/15">{r.performed_by}</span>}
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(r.performed_at)}</span>
                        </div>
                        <p className="text-[9px] font-mono text-white/20">{r.alert_id}</p>
                        {r.notes && <p className="text-[8px] text-white/20 mt-0.5">{r.notes}</p>}
                      </div>
                    </div>
                  ))}
                  {remediations.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No remediations recorded yet.</div>}
                </div>
              </div>
            )}

            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-DLP Invention Manifest · GP-NP-181</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[["DLPA","GP-#2745","DLP Policy Engine — 12 seeded policies covering PCI/HIPAA/ITAR/GDPR"],["DLPB","GP-#2746","Alert Intake — CRTA-sealed, channel-aware, hit-count tracker"],["DLPC","GP-#2747","Remediation Tracker — CRTA-sealed action log per alert"],["DLPD","GP-#2748","DLP Stats Engine — hit rates, false-positive rate, open alert count"],["DLPE","GP-#2749","DLP Evidence Bundle — CRTA-sealed NIST SC-28 / PCI / HIPAA pack"],["DLPF","GP-#2750","Email DLP — outbound email content scanner with quarantine action"],["DLPG","GP-#2751","Cloud Storage DLP — S3/SharePoint over-share and sensitive file finder"],["DLPH","GP-#2752","Endpoint DLP Sensor — USB, print, and clipboard exfiltration monitor"],["DLPI","GP-#2753","Sensitive Data Catalog — discovered PII/PHI/PCI asset registry"],["DLPJ","GP-#2754","False-Positive Feedback Loop — ML-style policy tuning from analyst verdicts"]].map(([id,gp,desc])=>(
                  <div key={id} className="flex gap-2 text-xs"><span className="font-mono text-purple-400/60 w-10 shrink-0">{id}</span><span className="text-white/20 font-mono w-16 shrink-0">{gp}</span><span className="text-white/40">{desc}</span></div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
