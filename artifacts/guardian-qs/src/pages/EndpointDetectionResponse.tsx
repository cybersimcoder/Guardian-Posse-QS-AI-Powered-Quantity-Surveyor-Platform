/**
 * FAM-EDR — Endpoint Detection & Response Dashboard
 * GP-#2795–#2804 · GP-NP-186
 *
 * Endpoint inventory, alert queue, FIM events, quarantine controller,
 * MITRE ATT&CK catalog.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_endpoints:number; isolated_endpoints:number; critical_endpoints:number; avg_endpoint_health:number; avg_endpoint_risk:number; open_alerts:number; critical_alerts:number; fim_events:number; quarantined:number; mitre_techniques:number; }
interface Endpoint { endpoint_id:string; hostname:string; os:string|null; ip:string|null; agent_ver:string|null; health:number; is_isolated:boolean; risk:number; status:string; last_seen:string; }
interface Alert { alert_id:string; hostname:string|null; os:string|null; mitre_tid:string|null; mitre_name:string|null; tactic:string|null; description:string; severity:string; status:string; process_name:string|null; detected_at:string; }
interface FimEvent { fim_id:string; hostname:string|null; file_path:string; event_type:string; actor:string|null; severity:string; crta_hash:string|null; occurred_at:string; }
interface QuarItem { quar_id:string; hostname:string|null; file_path:string; threat_name:string|null; reason:string|null; restored:boolean; quarantined_at:string; }
interface MitreTech { tid:string; name:string; tactic:string; severity:string; }

const SEV_STYLE: Record<string,string> = { critical:"text-red-400 border-red-500/20", high:"text-orange-400 border-orange-500/15", medium:"text-amber-400/70 border-amber-500/10", low:"text-white/20 border-white/5", informational:"text-white/10 border-white/5" };
const STATUS_DOT: Record<string,string> = { healthy:"bg-emerald-400", warning:"bg-amber-400", critical:"bg-red-400", isolated:"bg-purple-400", offline:"bg-white/20" };
const riskColor = (r:number) => r>=70?"text-red-400":r>=50?"text-orange-400":r>=30?"text-amber-400":"text-emerald-400";
const healthBar = (h:number) => h>=80?"bg-emerald-400/50":h>=60?"bg-amber-400/50":"bg-red-400/50";
const fmt = (iso:string) => new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"});
const OS_TYPES = ["Windows 11","Windows 10","Windows 7","macOS 14","Ubuntu 22","RHEL 9","Debian 12","CentOS 7"];
const EVENT_TYPES = ["create","modify","delete","rename","permission_change"] as const;
const TABS = ["endpoints","alerts","fim","quarantine","mitre"] as const;

export default function EndpointDetectionResponse() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [fim, setFim] = useState<FimEvent[]>([]);
  const [quar, setQuar] = useState<QuarItem[]>([]);
  const [mitre, setMitre] = useState<MitreTech[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<typeof TABS[number]>("endpoints");

  const [epForm, setEpForm] = useState({ hostname:"", os:"Windows 11", ip:"", agent_ver:"4.2.1", health:80, is_isolated:false });
  const [alertForm, setAlertForm] = useState({ endpoint_id:"", description:"", severity:"high", mitre_tid:"", mitre_name:"", process_name:"" });
  const [fimForm, setFimForm] = useState({ endpoint_id:"", file_path:"", event_type:"modify" as typeof EVENT_TYPES[number], actor:"", severity:"medium" });
  const [quarForm, setQuarForm] = useState({ endpoint_id:"", file_path:"", threat_name:"", reason:"" });

  const load = useCallback(async () => {
    try {
      const [sd,ed,ad,fd,qd,md] = await Promise.all([
        fetch(`${BASE}/edr/stats`).then(r=>r.json()),
        fetch(`${BASE}/edr/endpoints`).then(r=>r.json()),
        fetch(`${BASE}/edr/alerts`).then(r=>r.json()),
        fetch(`${BASE}/edr/fim`).then(r=>r.json()),
        fetch(`${BASE}/edr/quarantine`).then(r=>r.json()),
        fetch(`${BASE}/edr/mitre`).then(r=>r.json()),
      ]);
      setStats(sd as Stats); setEndpoints((ed.endpoints??[]) as Endpoint[]);
      setAlerts((ad.alerts??[]) as Alert[]); setFim((fd.events??[]) as FimEvent[]);
      setQuar((qd.items??[]) as QuarItem[]); setMitre((md.techniques??[]) as MitreTech[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const addEndpoint = async () => {
    if (!epForm.hostname) return;
    await fetch(`${BASE}/edr/endpoints`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(epForm) });
    setEpForm(p=>({...p,hostname:"",ip:""})); await load();
  };
  const isolateEndpoint = async (id:string, isolate:boolean) => {
    await fetch(`${BASE}/edr/endpoints/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({is_isolated:isolate,status:isolate?"isolated":"healthy"}) });
    await load();
  };
  const addAlert = async () => {
    if (!alertForm.description) return;
    await fetch(`${BASE}/edr/alerts`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...alertForm,endpoint_id:alertForm.endpoint_id||null}) });
    setAlertForm(p=>({...p,description:"",mitre_tid:"",mitre_name:"",process_name:""})); await load();
  };
  const resolveAlert = async (id:string) => {
    await fetch(`${BASE}/edr/alerts/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"resolved"}) });
    await load();
  };
  const addFim = async () => {
    if (!fimForm.file_path) return;
    await fetch(`${BASE}/edr/fim`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...fimForm,endpoint_id:fimForm.endpoint_id||null}) });
    setFimForm(p=>({...p,file_path:"",actor:""})); await load();
  };
  const addQuar = async () => {
    if (!quarForm.file_path) return;
    await fetch(`${BASE}/edr/quarantine`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...quarForm,endpoint_id:quarForm.endpoint_id||null}) });
    setQuarForm(p=>({...p,file_path:"",threat_name:"",reason:""})); await load();
  };
  const restoreQuar = async (id:string) => {
    await fetch(`${BASE}/edr/quarantine/${id}/restore`,{ method:"PATCH" });
    await load();
  };

  const tacticColor: Record<string,string> = { Execution:"text-red-400/60",Persistence:"text-orange-400/50",DefenseEvasion:"text-purple-400/50",CredentialAccess:"text-rose-400/50",LateralMovement:"text-amber-400/40",Impact:"text-red-400/80",InitialAccess:"text-emerald-400/50",Discovery:"text-sky-400/30",CommandAndControl:"text-indigo-400/50" };

  return (
    <>
      <SiteMeta title="Endpoint Detection & Response · GP" description="FAM-EDR — MITRE ATT&CK v14 + NIST SP 800-83 + CIS Control 10: Endpoint inventory, behavioral alerts, FIM, quarantine controller, MITRE technique catalog." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-EDR · GP-#2795–#2804 · GP-NP-186</p>
          <h1 className="text-2xl font-bold">Endpoint Detection & Response</h1>
          <p className="text-white/40 text-sm mt-1">MITRE ATT&CK v14 · NIST SP 800-83 · CISA EDR Guidance · CIS Control 10 · IEC 62443-2-1 OT EDR · Endpoint inventory · Behavioral detection · FIM · Quarantine · Threat hunt</p>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-emerald-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading endpoint posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-2 mb-8">
                {[
                  { label:"Endpoints",      value:stats.total_endpoints,       color:"text-white/30" },
                  { label:"Isolated",       value:stats.isolated_endpoints,    color:stats.isolated_endpoints>0?"text-purple-400":"text-white/15" },
                  { label:"Critical",       value:stats.critical_endpoints,    color:stats.critical_endpoints>0?"text-red-400":"text-emerald-400" },
                  { label:"Avg Health",     value:stats.avg_endpoint_health,   color:stats.avg_endpoint_health>=70?"text-emerald-400":"text-amber-400" },
                  { label:"Avg Risk",       value:stats.avg_endpoint_risk,     color:riskColor(stats.avg_endpoint_risk) },
                  { label:"Open Alerts",    value:stats.open_alerts,           color:stats.open_alerts>0?"text-red-400":"text-emerald-400" },
                  { label:"Crit Alerts",   value:stats.critical_alerts,       color:stats.critical_alerts>0?"text-red-400":"text-emerald-400" },
                  { label:"FIM Events",     value:stats.fim_events,            color:"text-sky-400/50" },
                  { label:"Quarantined",    value:stats.quarantined,           color:stats.quarantined>0?"text-orange-400":"text-emerald-400" },
                  { label:"MITRE Techs",    value:stats.mitre_techniques,      color:"text-indigo-400/40" },
                ].map(s=>(
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[8px] text-white/15 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}
            {stats && stats.critical_alerts > 0 && (
              <div className="border border-red-500/25 bg-red-500/5 rounded-xl p-3 mb-5">
                <p className="text-xs font-bold text-red-400">⚠ {stats.critical_alerts} critical endpoint alert(s) — investigate immediately</p>
              </div>
            )}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t=>(
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono uppercase whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-emerald-400 text-emerald-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t}</button>
              ))}
            </div>

            {/* Endpoints */}
            {tab==="endpoints" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EDRA · Endpoint Agent Inventory — {endpoints.length} agents</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Endpoint (EDRA)</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={epForm.hostname} onChange={e=>setEpForm(p=>({...p,hostname:e.target.value}))}
                      placeholder="Hostname" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-400" />
                    <select value={epForm.os} onChange={e=>setEpForm(p=>({...p,os:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {OS_TYPES.map(o=><option key={o} value={o}>{o}</option>)}
                    </select>
                    <input type="text" value={epForm.ip} onChange={e=>setEpForm(p=>({...p,ip:e.target.value}))}
                      placeholder="IP address" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={epForm.agent_ver} onChange={e=>setEpForm(p=>({...p,agent_ver:e.target.value}))}
                      placeholder="Agent version" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-white/30 font-mono">Health:</span>
                      <input type="range" min={0} max={100} value={epForm.health} onChange={e=>setEpForm(p=>({...p,health:Number(e.target.value)}))}
                        className="flex-1 accent-emerald-400" />
                      <span className="text-xs font-mono text-emerald-400/60">{epForm.health}</span>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-white/40 cursor-pointer">
                      <input type="checkbox" checked={epForm.is_isolated} onChange={e=>setEpForm(p=>({...p,is_isolated:e.target.checked}))} className="accent-purple-400" />Isolate immediately
                    </label>
                  </div>
                  <button onClick={addEndpoint} disabled={!epForm.hostname}
                    className="py-2 px-5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-mono rounded-lg hover:bg-emerald-500/15 transition-all disabled:opacity-50">
                    Register Endpoint (EDRA)
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {endpoints.map(e=>(
                    <div key={e.endpoint_id} className={`border rounded-xl p-4 ${e.is_isolated?"border-purple-500/25":e.status==="critical"?"border-red-500/20":"border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-2">
                        <div className={`w-2 h-2 rounded-full shrink-0 ${STATUS_DOT[e.status]??"bg-white/20"}`} />
                        <p className="text-xs font-bold font-mono text-white/60 flex-1">{e.hostname}</p>
                        {e.is_isolated && <span className="text-[8px] font-mono text-purple-400 border border-purple-500/20 px-1 rounded">ISOLATED</span>}
                        <span className={`text-[9px] font-bold font-mono ${riskColor(e.risk)}`}>Risk {e.risk}</span>
                      </div>
                      <div className="flex gap-2 text-[8px] font-mono text-white/15 mb-2">
                        <span>{e.os}</span>
                        <span>{e.ip}</span>
                        <span>v{e.agent_ver}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-white/5 rounded-full h-1">
                          <div className={`h-1 rounded-full ${healthBar(e.health)}`} style={{width:`${e.health}%`}} />
                        </div>
                        <span className="text-[8px] font-mono text-white/15">{e.health}%</span>
                        <button onClick={()=>isolateEndpoint(e.endpoint_id,!e.is_isolated)}
                          className={`text-[7px] font-mono border px-1.5 py-0.5 rounded transition-all ${e.is_isolated?"border-emerald-500/15 text-emerald-400/40 hover:bg-emerald-500/8":"border-purple-500/15 text-purple-400/40 hover:bg-purple-500/8"}`}>
                          {e.is_isolated?"Reconnect":"Isolate"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Alerts */}
            {tab==="alerts" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EDRB · Alert Queue — {alerts.length} alerts ({alerts.filter(a=>a.status==="open").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Alert (EDRB) — MITRE-Mapped, CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={alertForm.endpoint_id} onChange={e=>setAlertForm(p=>({...p,endpoint_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Endpoint (optional)</option>
                      {endpoints.map(e=><option key={e.endpoint_id} value={e.endpoint_id}>{e.hostname}</option>)}
                    </select>
                    <select value={alertForm.severity} onChange={e=>setAlertForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["informational","low","medium","high","critical"].map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={alertForm.mitre_tid} onChange={e=>setAlertForm(p=>({...p,mitre_tid:e.target.value}))}
                      placeholder="MITRE TID (e.g. T1059.001)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={alertForm.process_name} onChange={e=>setAlertForm(p=>({...p,process_name:e.target.value}))}
                      placeholder="Process name (e.g. powershell.exe)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={alertForm.description} onChange={e=>setAlertForm(p=>({...p,description:e.target.value}))}
                      placeholder="Alert description" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-400" />
                  </div>
                  <button onClick={addAlert} disabled={!alertForm.description}
                    className="py-2 px-5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-mono rounded-lg hover:bg-emerald-500/15 transition-all disabled:opacity-50">
                    Log Alert (EDRB) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {alerts.map(a=>(
                    <div key={a.alert_id} className={`border rounded-xl p-3 flex items-start gap-3 ${a.status==="open"?SEV_STYLE[a.severity]?.split(" ")[1]??"":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[a.severity]}`}>{a.severity}</span>
                          {a.mitre_tid && <span className="text-[9px] font-mono text-indigo-400/50">{a.mitre_tid}</span>}
                          {a.tactic && <span className="text-[9px] font-mono text-white/15">{a.tactic}</span>}
                          {a.hostname && <span className="text-[9px] font-mono text-white/10">{a.hostname}</span>}
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(a.detected_at)}</span>
                        </div>
                        <p className="text-xs text-white/60">{a.description}</p>
                        {a.process_name && <p className="text-[9px] font-mono text-white/20">{a.process_name}</p>}
                      </div>
                      {a.status==="open" && <button onClick={()=>resolveAlert(a.alert_id)}
                        className="shrink-0 text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-1.5 py-0.5 rounded hover:bg-emerald-500/8 transition-all">Resolve</button>}
                    </div>
                  ))}
                  {alerts.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No alerts. Log one above.</div>}
                </div>
              </div>
            )}

            {/* FIM */}
            {tab==="fim" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EDRC · File Integrity Monitor — {fim.length} events</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log FIM Event (EDRC) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={fimForm.endpoint_id} onChange={e=>setFimForm(p=>({...p,endpoint_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Endpoint (optional)</option>
                      {endpoints.map(e=><option key={e.endpoint_id} value={e.endpoint_id}>{e.hostname}</option>)}
                    </select>
                    <select value={fimForm.event_type} onChange={e=>setFimForm(p=>({...p,event_type:e.target.value as typeof EVENT_TYPES[number]}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {EVENT_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={fimForm.file_path} onChange={e=>setFimForm(p=>({...p,file_path:e.target.value}))}
                      placeholder="File path (e.g. /etc/passwd)" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-400" />
                    <input type="text" value={fimForm.actor} onChange={e=>setFimForm(p=>({...p,actor:e.target.value}))}
                      placeholder="Actor (user/process)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={fimForm.severity} onChange={e=>setFimForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["low","medium","high","critical"].map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <button onClick={addFim} disabled={!fimForm.file_path}
                    className="py-2 px-5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-mono rounded-lg hover:bg-emerald-500/15 transition-all disabled:opacity-50">
                    Log FIM Event (EDRC) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-1.5">
                  {fim.map(f=>(
                    <div key={f.fim_id} className={`border rounded-xl p-3 flex items-center gap-3 border-white/8`}>
                      <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded shrink-0 ${SEV_STYLE[f.severity]}`}>{f.event_type}</span>
                      <span className="text-xs font-mono text-white/50 flex-1 truncate">{f.file_path}</span>
                      {f.hostname && <span className="text-[9px] font-mono text-white/15 shrink-0">{f.hostname}</span>}
                      {f.actor && <span className="text-[9px] font-mono text-white/10 shrink-0">{f.actor}</span>}
                      <span className="text-[8px] font-mono text-white/10 shrink-0">{fmt(f.occurred_at)}</span>
                    </div>
                  ))}
                  {fim.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No FIM events. Log one above.</div>}
                </div>
              </div>
            )}

            {/* Quarantine */}
            {tab==="quarantine" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EDRD · Quarantine Controller — {quar.filter(q=>!q.restored).length} active</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Quarantine File (EDRD) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={quarForm.endpoint_id} onChange={e=>setQuarForm(p=>({...p,endpoint_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Endpoint (optional)</option>
                      {endpoints.map(e=><option key={e.endpoint_id} value={e.endpoint_id}>{e.hostname}</option>)}
                    </select>
                    <input type="text" value={quarForm.threat_name} onChange={e=>setQuarForm(p=>({...p,threat_name:e.target.value}))}
                      placeholder="Threat name (e.g. Ransomware.Lockbit)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={quarForm.file_path} onChange={e=>setQuarForm(p=>({...p,file_path:e.target.value}))}
                      placeholder="File path" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-400" />
                    <input type="text" value={quarForm.reason} onChange={e=>setQuarForm(p=>({...p,reason:e.target.value}))}
                      placeholder="Reason" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addQuar} disabled={!quarForm.file_path}
                    className="py-2 px-5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-mono rounded-lg hover:bg-emerald-500/15 transition-all disabled:opacity-50">
                    Quarantine (EDRD) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {quar.map(q=>(
                    <div key={q.quar_id} className={`border rounded-xl p-3 flex items-center gap-3 ${q.restored?"border-white/5 opacity-40":"border-orange-500/15"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          {q.threat_name && <span className="text-[9px] font-mono text-orange-400/60">{q.threat_name}</span>}
                          {q.hostname && <span className="text-[9px] font-mono text-white/15">{q.hostname}</span>}
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(q.quarantined_at)}</span>
                        </div>
                        <p className="text-xs font-mono text-white/50 truncate">{q.file_path}</p>
                        {q.reason && <p className="text-[9px] text-white/15">{q.reason}</p>}
                      </div>
                      {!q.restored && <button onClick={()=>restoreQuar(q.quar_id)}
                        className="shrink-0 text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-1.5 py-0.5 rounded hover:bg-emerald-500/8 transition-all">Restore</button>}
                    </div>
                  ))}
                  {quar.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No quarantine items. Add one above.</div>}
                </div>
              </div>
            )}

            {/* MITRE */}
            {tab==="mitre" && (
              <div>
                <p className="text-sm text-white/40 mb-4">EDRE · MITRE ATT&CK Catalog — {mitre.length} techniques across 8 tactics</p>
                <div className="space-y-1.5">
                  {mitre.map(t=>(
                    <div key={t.tid} className="border border-white/8 rounded-xl p-3 flex items-center gap-3">
                      <span className="text-[9px] font-mono text-indigo-400/50 w-20 shrink-0">{t.tid}</span>
                      <span className={`text-[9px] font-mono w-24 shrink-0 ${tacticColor[t.tactic]??""}`}>{t.tactic}</span>
                      <span className="text-xs text-white/50 flex-1">{t.name}</span>
                      <span className={`text-[9px] font-mono shrink-0 border px-1.5 py-0.5 rounded ${SEV_STYLE[t.severity]}`}>{t.severity}</span>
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
