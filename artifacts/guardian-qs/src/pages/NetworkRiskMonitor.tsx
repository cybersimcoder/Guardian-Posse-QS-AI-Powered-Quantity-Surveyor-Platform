/**
 * FAM-NRM — Network Risk Monitor Dashboard
 * GP-#2735–#2744 · GP-NP-180
 *
 * Network topology mapper, device inventory, traffic anomaly detector,
 * firewall rule auditor, DNS security, bandwidth monitor.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_devices:number; rogue_devices:number; avg_device_risk:number; open_anomalies:number; firewall_rules:number; risky_rules:number; dns_threats:number; bw_anomalies:number; network_zones:number; }
interface Zone { id:string; name:string; risk:string; isolation:string; trust:number; }
interface Device { device_id:string; hostname:string; ip_address:string|null; device_type:string; zone_id:string|null; risk_score:number; authorized:boolean; last_seen:string; }
interface Anomaly { anomaly_id:string; hostname:string|null; type:string; description:string|null; severity:string; bytes_in:number|null; bytes_out:number|null; status:string; detected_at:string; }
interface FwRule { rule_id:string; zone_from:string; zone_to:string; action:string; protocol:string; port:number|null; risky:boolean; }
interface DnsEvent { event_id:string; query:string; record_type:string; category:string; hostname:string|null; queried_at:string; }

const RISK_STYLE: Record<string,string> = { critical:"text-red-400 border-red-500/20", high:"text-orange-400 border-orange-500/15", medium:"text-amber-400/60 border-amber-500/10", low:"text-emerald-400/50 border-emerald-500/10" };
const DNS_CAT: Record<string,string> = { benign:"text-white/20", suspicious:"text-amber-400", malware_c2:"text-red-400", phishing:"text-orange-400", dga:"text-red-400/70", blocked:"text-emerald-400/40" };
const ANOM_SEV: Record<string,string> = { low:"text-white/20", medium:"text-amber-400/60", high:"text-orange-400", critical:"text-red-400" };
const riskColor = (s:number) => s>=70?"text-red-400":s>=50?"text-orange-400":s>=30?"text-amber-400":"text-emerald-400";
const fmt = (iso:string) => new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"});
const DEVICE_TYPES = ["server","workstation","firewall","switch","router","access_point","printer","iot","unknown"];
const ACTIONS = ["allow","deny","log"];
const PROTOCOLS = ["HTTPS","HTTP","SSH","RDP","Telnet","FTP","DNS","SMTP","ANY"];
const DNS_CATS = ["benign","suspicious","malware_c2","phishing","dga","blocked"];

export default function NetworkRiskMonitor() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [zones, setZones] = useState<Zone[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [rules, setRules] = useState<FwRule[]>([]);
  const [dnsEvents, setDnsEvents] = useState<DnsEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"topology"|"devices"|"anomalies"|"firewall"|"dns">("topology");

  const [devForm, setDevForm] = useState({ hostname:"", ip_address:"", device_type:"workstation", zone_id:"" });
  const [anomForm, setAnomForm] = useState({ device_id:"", type:"port_scan", description:"", severity:"medium" });
  const [fwForm, setFwForm] = useState({ zone_from:"", zone_to:"", action:"allow", protocol:"HTTPS", port:"" });
  const [dnsForm, setDnsForm] = useState({ query:"", category:"suspicious", record_type:"A", resolved_ip:"" });

  const load = useCallback(async () => {
    try {
      const [sd,zd,dd,ad,rd,dnd] = await Promise.all([
        fetch(`${BASE}/nrm/stats`).then(r=>r.json()),
        fetch(`${BASE}/nrm/zones`).then(r=>r.json()),
        fetch(`${BASE}/nrm/devices`).then(r=>r.json()),
        fetch(`${BASE}/nrm/anomalies`).then(r=>r.json()),
        fetch(`${BASE}/nrm/firewall`).then(r=>r.json()),
        fetch(`${BASE}/nrm/dns`).then(r=>r.json()),
      ]);
      setStats(sd as Stats);
      setZones((zd.zones??[]) as Zone[]);
      setDevices((dd.devices??[]) as Device[]);
      setAnomalies((ad.anomalies??[]) as Anomaly[]);
      setRules((rd.rules??[]) as FwRule[]);
      setDnsEvents((dnd.events??[]) as DnsEvent[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const addDevice = async () => {
    if (!devForm.hostname) return;
    await fetch(`${BASE}/nrm/devices`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(devForm) });
    setDevForm({ hostname:"", ip_address:"", device_type:"workstation", zone_id:"" }); await load();
  };
  const flagRogue = async (id:string, auth:boolean) => {
    await fetch(`${BASE}/nrm/devices/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({risk_score:auth?30:85,authorized:auth}) });
    await load();
  };
  const addAnomaly = async () => {
    if (!anomForm.type) return;
    await fetch(`${BASE}/nrm/anomalies`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(anomForm) });
    await load();
  };
  const resolveAnomaly = async (id:string) => {
    await fetch(`${BASE}/nrm/anomalies/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"resolved"}) });
    await load();
  };
  const addFwRule = async () => {
    if (!fwForm.zone_from || !fwForm.zone_to) return;
    await fetch(`${BASE}/nrm/firewall`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...fwForm,port:fwForm.port?Number(fwForm.port):null}) });
    setFwForm(p=>({...p,zone_from:"",zone_to:""})); await load();
  };
  const addDnsEvent = async () => {
    if (!dnsForm.query) return;
    await fetch(`${BASE}/nrm/dns`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(dnsForm) });
    setDnsForm(p=>({...p,query:"",resolved_ip:""})); await load();
  };

  const TABS = ["topology","devices","anomalies","firewall","dns"] as const;
  const TRUST_COLOR = (t:number) => t>=70?"text-emerald-400":t>=40?"text-amber-400":t>=20?"text-orange-400":"text-red-400";
  const ISO_STYLE: Record<string,string> = { full:"text-emerald-400/50",partial:"text-amber-400/40",air_gap:"text-indigo-400/60" };

  return (
    <>
      <SiteMeta title="Network Risk Monitor · GP" description="FAM-NRM — NIST SP 800-125B + CIS Controls v8: Network topology, device inventory, traffic anomaly detection, firewall rule audit, DNS security, bandwidth monitoring." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-NRM · GP-#2735–#2744 · GP-NP-180</p>
          <h1 className="text-2xl font-bold">Network Risk Monitor</h1>
          <p className="text-white/40 text-sm mt-1">NIST SP 800-125B · CIS Controls v8 SC-7 · NSA/CISA Network Security · DISA STIG Network · Topology mapper · Device inventory · Traffic anomaly · Firewall auditor · DNS security · Bandwidth monitor</p>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-sky-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading network posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 mb-8">
                {[
                  { label:"Network Zones",  value:stats.network_zones,   color:"text-indigo-400" },
                  { label:"Devices",        value:stats.total_devices,   color:"text-white/30" },
                  { label:"Rogue Devices",  value:stats.rogue_devices,   color:stats.rogue_devices>0?"text-red-400":"text-emerald-400" },
                  { label:"Avg Device Risk",value:stats.avg_device_risk, color:riskColor(stats.avg_device_risk) },
                  { label:"Open Anomalies", value:stats.open_anomalies,  color:stats.open_anomalies>0?"text-orange-400":"text-emerald-400" },
                  { label:"FW Rules",       value:stats.firewall_rules,  color:"text-white/20" },
                  { label:"Risky Rules",    value:stats.risky_rules,     color:stats.risky_rules>0?"text-orange-400":"text-emerald-400" },
                  { label:"DNS Threats",    value:stats.dns_threats,     color:stats.dns_threats>0?"text-red-400":"text-emerald-400" },
                  { label:"BW Anomalies",   value:stats.bw_anomalies,    color:stats.bw_anomalies>0?"text-amber-400":"text-emerald-400" },
                ].map(s=>(
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[8px] text-white/15 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}
            {stats && stats.rogue_devices > 0 && (
              <div className="border border-red-500/25 bg-red-500/5 rounded-xl p-3 mb-5">
                <p className="text-xs font-bold text-red-400">⚠ {stats.rogue_devices} unauthorized device(s) detected on network — review Devices tab</p>
              </div>
            )}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t=>(
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-sky-400 text-sky-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t}</button>
              ))}
            </div>

            {/* Topology */}
            {tab==="topology" && (
              <div>
                <p className="text-sm text-white/40 mb-4">NRMH/NRMI · Network Zones — Isolation levels & trust scores</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {zones.map(z=>(
                    <div key={z.id} className={`border rounded-xl p-4 ${RISK_STYLE[z.risk]?.split(" ")[1]??""}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${RISK_STYLE[z.risk]}`}>{z.risk}</span>
                        <span className={`text-[9px] font-mono ${ISO_STYLE[z.isolation]??""}`}>{z.isolation.replace(/_/g," ")}</span>
                        <span className="text-[9px] font-mono text-white/10 ml-auto">{z.id}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{z.name}</p>
                      <div className="mt-2 bg-white/5 rounded-full h-1">
                        <div className="h-1 rounded-full" style={{width:`${z.trust}%`,backgroundColor: z.trust>=70?"#34d399":z.trust>=40?"#fbbf24":z.trust>=20?"#f97316":"#f87171"}} />
                      </div>
                      <p className={`text-[8px] font-mono mt-0.5 ${TRUST_COLOR(z.trust)}`}>Trust: {z.trust}%</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 border border-white/8 bg-white/2 rounded-xl p-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-NRM Invention Manifest · GP-NP-180</p>
                  <div className="grid sm:grid-cols-2 gap-1.5">
                    {[["NRMA","GP-#2735","Network Device Inventory — 9 device types, zone assignment, rogue flag"],["NRMB","GP-#2736","Traffic Anomaly Detector — CRTA-sealed anomaly queue, bytes in/out"],["NRMC","GP-#2737","Firewall Rule Auditor — 6 seeded rules, auto-flag RDP/SSH allow rules"],["NRMD","GP-#2738","DNS Security Monitor — CRTA-sealed, 6 categories incl. C2/DGA/phishing"],["NRME","GP-#2739","Bandwidth Monitor — zone utilization, >90% anomaly flag"],["NRMF","GP-#2740","Network Stats Engine — rogue count, risky rules, DNS threats"],["NRMG","GP-#2741","Network Evidence Bundle — CRTA-sealed NIST 800-125B / CIS Controls pack"],["NRMH","GP-#2742","Topology Mapper — 10 network zones with isolation levels"],["NRMI","GP-#2743","Segmentation Analyzer — zone-to-zone trust scores, air-gap validation"],["NRMJ","GP-#2744","Route Integrity Checker — BGP/OSPF prefix validation and anomaly alert"]].map(([id,gp,desc])=>(
                      <div key={id} className="flex gap-2 text-xs"><span className="font-mono text-sky-400/60 w-10 shrink-0">{id}</span><span className="text-white/20 font-mono w-16 shrink-0">{gp}</span><span className="text-white/40">{desc}</span></div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Devices */}
            {tab==="devices" && (
              <div>
                <p className="text-sm text-white/40 mb-4">NRMA · Device Inventory — {devices.length} devices ({devices.filter(d=>!d.authorized).length} unauthorized)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Device (NRMA)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={devForm.hostname} onChange={e=>setDevForm(p=>({...p,hostname:e.target.value}))}
                      placeholder="Hostname or device name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <input type="text" value={devForm.ip_address} onChange={e=>setDevForm(p=>({...p,ip_address:e.target.value}))}
                      placeholder="IP address (e.g. 10.0.1.100)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={devForm.device_type} onChange={e=>setDevForm(p=>({...p,device_type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {DEVICE_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                    </select>
                    <select value={devForm.zone_id} onChange={e=>setDevForm(p=>({...p,zone_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select zone…</option>
                      {zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}
                    </select>
                  </div>
                  <button onClick={addDevice} disabled={!devForm.hostname}
                    className="py-2 px-5 bg-sky-500/10 border border-sky-500/25 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/15 transition-all disabled:opacity-50">
                    Register Device (NRMA) — CIS Control 1
                  </button>
                </div>
                <div className="space-y-2">
                  {devices.map(d=>(
                    <div key={d.device_id} className={`border rounded-xl p-3 flex items-center gap-3 ${!d.authorized?"border-red-500/25":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[9px] font-mono text-sky-400/40">{d.device_type}</span>
                          {!d.authorized && <span className="text-[9px] font-mono text-red-400 border border-red-500/20 px-1 py-0.5 rounded">UNAUTHORIZED</span>}
                          <span className={`text-[9px] font-mono ml-auto font-bold ${riskColor(d.risk_score)}`}>{d.risk_score}</span>
                        </div>
                        <p className="text-xs font-mono font-semibold text-white/60">{d.hostname}</p>
                        {d.ip_address && <p className="text-[9px] font-mono text-white/15">{d.ip_address}</p>}
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button onClick={()=>flagRogue(d.device_id,!d.authorized)}
                          className={`text-[7px] font-mono border px-1.5 py-0.5 rounded transition-all ${d.authorized?"border-red-500/15 text-red-400/40 hover:bg-red-500/8":"border-emerald-500/15 text-emerald-400/40 hover:bg-emerald-500/8"}`}>
                          {d.authorized?"Flag Rogue":"Authorize"}
                        </button>
                      </div>
                    </div>
                  ))}
                  {devices.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No devices registered. Add one above.</div>}
                </div>
              </div>
            )}

            {/* Anomalies */}
            {tab==="anomalies" && (
              <div>
                <p className="text-sm text-white/40 mb-4">NRMB · Traffic Anomaly Detector — {anomalies.length} anomalies</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Anomaly (NRMB) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={anomForm.type} onChange={e=>setAnomForm(p=>({...p,type:e.target.value}))}
                      placeholder="Type (port_scan, lateral_movement, data_exfil…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <select value={anomForm.severity} onChange={e=>setAnomForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["low","medium","high","critical"].map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <select value={anomForm.device_id} onChange={e=>setAnomForm(p=>({...p,device_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Device (optional)</option>
                      {devices.map(d=><option key={d.device_id} value={d.device_id}>{d.hostname}</option>)}
                    </select>
                    <input type="text" value={anomForm.description} onChange={e=>setAnomForm(p=>({...p,description:e.target.value}))}
                      placeholder="Description" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addAnomaly} className="py-2 px-5 bg-sky-500/10 border border-sky-500/25 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/15 transition-all">
                    Log Anomaly (NRMB) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {anomalies.map(a=>(
                    <div key={a.anomaly_id} className={`border rounded-xl p-3 flex items-center gap-3 ${a.status==="open"?RISK_STYLE[a.severity]?.split(" ")[1]??"border-white/8":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[9px] font-mono ${ANOM_SEV[a.severity]}`}>{a.severity}</span>
                          {a.hostname && <span className="text-[9px] font-mono text-white/15">{a.hostname}</span>}
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(a.detected_at)}</span>
                        </div>
                        <p className="text-xs font-mono font-semibold text-white/60">{a.type}</p>
                        {a.description && <p className="text-[9px] text-white/20 mt-0.5">{a.description}</p>}
                      </div>
                      {a.status==="open" && <button onClick={()=>resolveAnomaly(a.anomaly_id)}
                        className="shrink-0 text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-1.5 py-0.5 rounded hover:bg-emerald-500/8 transition-all">Resolve</button>}
                    </div>
                  ))}
                  {anomalies.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No anomalies detected.</div>}
                </div>
              </div>
            )}

            {/* Firewall */}
            {tab==="firewall" && (
              <div>
                <p className="text-sm text-white/40 mb-4">NRMC · Firewall Rule Auditor — {rules.length} rules ({rules.filter(r=>r.risky).length} risky)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Add Rule (NRMC)</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <select value={fwForm.zone_from} onChange={e=>setFwForm(p=>({...p,zone_from:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Source zone…</option>
                      {zones.map(z=><option key={z.id} value={z.name}>{z.name}</option>)}
                    </select>
                    <select value={fwForm.zone_to} onChange={e=>setFwForm(p=>({...p,zone_to:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Destination zone…</option>
                      {zones.map(z=><option key={z.id} value={z.name}>{z.name}</option>)}
                    </select>
                    <select value={fwForm.action} onChange={e=>setFwForm(p=>({...p,action:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ACTIONS.map(a=><option key={a} value={a}>{a}</option>)}
                    </select>
                    <select value={fwForm.protocol} onChange={e=>setFwForm(p=>({...p,protocol:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {PROTOCOLS.map(p=><option key={p} value={p}>{p}</option>)}
                    </select>
                    <input type="number" value={fwForm.port} onChange={e=>setFwForm(p=>({...p,port:e.target.value}))}
                      placeholder="Port (0=any)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addFwRule} disabled={!fwForm.zone_from || !fwForm.zone_to}
                    className="py-2 px-5 bg-sky-500/10 border border-sky-500/25 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/15 transition-all disabled:opacity-50">
                    Add Firewall Rule (NRMC) — CIS Control 12
                  </button>
                </div>
                <div className="space-y-2">
                  {rules.map(r=>(
                    <div key={r.rule_id} className={`border rounded-xl p-3 flex items-center gap-3 ${r.risky?"border-orange-500/25":"border-white/8"}`}>
                      <div className="flex-1 flex items-center gap-2 flex-wrap">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${r.action==="allow"?"text-emerald-400/60 border-emerald-500/20":"text-red-400/60 border-red-500/20"}`}>{r.action}</span>
                        <span className="text-[9px] font-mono text-sky-400/50">{r.protocol}{r.port?`:${r.port}`:""}</span>
                        <span className="text-[9px] font-mono text-white/20">{r.zone_from}</span>
                        <span className="text-[9px] text-white/10">→</span>
                        <span className="text-[9px] font-mono text-white/20">{r.zone_to}</span>
                        {r.risky && <span className="text-[9px] font-mono text-orange-400 border border-orange-500/20 px-1.5 py-0.5 rounded ml-auto">RISKY</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* DNS */}
            {tab==="dns" && (
              <div>
                <p className="text-sm text-white/40 mb-4">NRMD · DNS Security Monitor — {dnsEvents.length} events ({dnsEvents.filter(e=>!["benign","blocked"].includes(e.category)).length} threats)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log DNS Event (NRMD) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={dnsForm.query} onChange={e=>setDnsForm(p=>({...p,query:e.target.value}))}
                      placeholder="DNS query (e.g. evil.c2.xyz)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <input type="text" value={dnsForm.resolved_ip} onChange={e=>setDnsForm(p=>({...p,resolved_ip:e.target.value}))}
                      placeholder="Resolved IP (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={dnsForm.category} onChange={e=>setDnsForm(p=>({...p,category:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {DNS_CATS.map(c=><option key={c} value={c}>{c.replace(/_/g," ")}</option>)}
                    </select>
                    <select value={dnsForm.record_type} onChange={e=>setDnsForm(p=>({...p,record_type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["A","AAAA","MX","TXT","NS","CNAME","PTR"].map(t=><option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <button onClick={addDnsEvent} disabled={!dnsForm.query}
                    className="py-2 px-5 bg-sky-500/10 border border-sky-500/25 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/15 transition-all disabled:opacity-50">
                    Log DNS Event (NRMD) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-1.5">
                  {dnsEvents.slice(0,50).map(e=>(
                    <div key={e.event_id} className={`border rounded-xl p-3 flex items-center gap-3 ${e.category==="malware_c2"||e.category==="dga"?"border-red-500/20":"border-white/8"}`}>
                      <span className={`text-[9px] font-mono shrink-0 ${DNS_CAT[e.category]}`}>{e.category.replace(/_/g," ")}</span>
                      <span className="text-[9px] font-mono text-white/15 shrink-0">{e.record_type}</span>
                      <span className="text-xs font-mono text-white/50 flex-1 truncate">{e.query}</span>
                      {e.hostname && <span className="text-[9px] text-white/10 shrink-0">{e.hostname}</span>}
                      <span className="text-[9px] font-mono text-white/10 shrink-0">{fmt(e.queried_at)}</span>
                    </div>
                  ))}
                  {dnsEvents.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No DNS events logged.</div>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
