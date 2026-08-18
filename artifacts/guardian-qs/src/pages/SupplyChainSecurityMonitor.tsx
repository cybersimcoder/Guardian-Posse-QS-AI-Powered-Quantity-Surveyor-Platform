/**
 * FAM-SSM — Supply Chain Security Monitor Dashboard
 * GP-#2715–#2724 · GP-NP-178
 *
 * Vendor risk scoring, SBOM tracker, third-party SLA monitor,
 * supply chain incident log, vendor questionnaire engine,
 * open-source risk scanner, software provenance ledger,
 * 4th-party exposure tracker, CRTA-sealed SCRM evidence.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_vendors:number; critical_vendors:number; avg_risk_score:number; sbom_components:number; critical_vulns:number; sla_records:number; sla_breaches:number; open_incidents:number; questionnaires:number; }
interface Vendor { vendor_id:string; name:string; category:string; tier:number; country:string|null; criticality:string; risk_score:number; certifications:string|null; status:string; incident_count:number; sbom_components:number; critical_vulns:number; }
interface SbomRow { sbom_id:string; component:string; version:string|null; license:string; vendor_name:string|null; vulnerabilities:number; critical_vulns:number; }
interface SlaRow { sla_id:string; vendor_name:string|null; metric:string; target:number; actual:number; breach:boolean; period:string; }
interface SsmIncident { incident_id:string; vendor_name:string|null; title:string; type:string; severity:string; status:string; reported_at:string; }

const CRIT_STYLE: Record<string,string> = { critical:"text-red-400 border-red-500/20", high:"text-orange-400 border-orange-500/15", medium:"text-amber-400/60 border-amber-500/10", low:"text-white/20 border-white/8" };
const TIER_BORDER: Record<number,string> = { 1:"border-red-500/15", 2:"border-orange-500/10", 3:"border-white/8", 4:"border-white/5" };
const fmt = (iso:string|null) => iso ? new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"}) : "—";
const riskColor = (s:number) => s>=70?"text-red-400":s>=50?"text-orange-400":s>=30?"text-amber-400":"text-emerald-400";
const INC_STATUS: Record<string,string> = { open:"text-red-400",investigating:"text-amber-400",mitigated:"text-sky-400",resolved:"text-emerald-400",closed:"text-white/15" };

export default function SupplyChainSecurityMonitor() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [sbom, setSbom] = useState<SbomRow[]>([]);
  const [sla, setSla] = useState<SlaRow[]>([]);
  const [incidents, setIncidents] = useState<SsmIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"vendors"|"sbom"|"sla"|"incidents">("vendors");

  const [vendorForm, setVendorForm] = useState({ name:"", category:"", tier:"3", country:"", criticality:"medium" });
  const [sbomForm, setSbomForm] = useState({ component:"", version:"", license:"MIT", vendor_id:"", vulnerabilities:"0", critical_vulns:"0" });
  const [slaForm, setSlaForm] = useState({ vendor_id:"", metric:"uptime", target:"99.9", actual:"" });
  const [incForm, setIncForm] = useState({ vendor_id:"", title:"", type:"disruption", severity:"high", impact:"" });
  const [incResult, setIncResult] = useState<string|null>(null);

  const load = useCallback(async () => {
    try {
      const [sd,vd,sbd,sld,id] = await Promise.all([
        fetch(`${BASE}/ssm/stats`).then(r=>r.json()),
        fetch(`${BASE}/ssm/vendors`).then(r=>r.json()),
        fetch(`${BASE}/ssm/sbom`).then(r=>r.json()),
        fetch(`${BASE}/ssm/sla`).then(r=>r.json()),
        fetch(`${BASE}/ssm/incidents`).then(r=>r.json()),
      ]);
      setStats(sd as Stats);
      setVendors((vd.vendors??[]) as Vendor[]);
      setSbom((sbd.components??[]) as SbomRow[]);
      setSla((sld.records??[]) as SlaRow[]);
      setIncidents((id.incidents??[]) as SsmIncident[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const addVendor = async () => {
    if (!vendorForm.name || !vendorForm.category) return;
    await fetch(`${BASE}/ssm/vendors`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({...vendorForm,tier:Number(vendorForm.tier)}) });
    setVendorForm({ name:"", category:"", tier:"3", country:"", criticality:"medium" }); await load();
  };
  const addSbom = async () => {
    if (!sbomForm.component) return;
    await fetch(`${BASE}/ssm/sbom`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...sbomForm, vendor_id:sbomForm.vendor_id||null, vulnerabilities:Number(sbomForm.vulnerabilities), critical_vulns:Number(sbomForm.critical_vulns)}) });
    setSbomForm({ component:"", version:"", license:"MIT", vendor_id:"", vulnerabilities:"0", critical_vulns:"0" }); await load();
  };
  const addSla = async () => {
    if (!slaForm.vendor_id || !slaForm.metric || !slaForm.actual) return;
    await fetch(`${BASE}/ssm/sla`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...slaForm,target:Number(slaForm.target),actual:Number(slaForm.actual)}) });
    setSlaForm(p=>({...p,actual:""})); await load();
  };
  const addIncident = async () => {
    if (!incForm.title) return;
    const r = await fetch(`${BASE}/ssm/incidents`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...incForm,vendor_id:incForm.vendor_id||null}) }).then(d=>d.json()) as {incident?:{incident_id:string}};
    setIncResult(r.incident?.incident_id ?? null); await load();
  };
  const closeIncident = async (id:string) => {
    await fetch(`${BASE}/ssm/incidents/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"resolved"}) });
    await load();
  };
  const updateVendorRisk = async (id:string, score:number) => {
    await fetch(`${BASE}/ssm/vendors/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({risk_score:score,status:"active"}) });
    await load();
  };

  const TIERS = ["1","2","3","4"];
  const CRITS = ["critical","high","medium","low"];
  const SEV = ["low","medium","high","critical"];
  const TABS = ["vendors","sbom","sla","incidents"] as const;

  return (
    <>
      <SiteMeta title="Supply Chain Security Monitor · GP" description="FAM-SSM — NIST SP 800-161r1 + CISA SCRM: Vendor risk, SBOM tracker, SLA monitor, supply chain incident log, vendor questionnaires." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-SSM · GP-#2715–#2724 · GP-NP-178</p>
          <h1 className="text-2xl font-bold">Supply Chain Security Monitor</h1>
          <p className="text-white/40 text-sm mt-1">NIST SP 800-161r1 · CISA SCRM · EO 14028 · ISO 28000 · Vendor risk scoring · SBOM tracker · SLA monitor · Supply chain incident log · Questionnaire engine</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-orange-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading supply chain posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 mb-8">
                {[
                  { label:"Total Vendors",   value:stats.total_vendors,    color:"text-white/50" },
                  { label:"Critical Vendors",value:stats.critical_vendors, color:stats.critical_vendors>0?"text-red-400":"text-emerald-400" },
                  { label:"Avg Risk Score",  value:stats.avg_risk_score,   color:riskColor(stats.avg_risk_score) },
                  { label:"SBOM Components", value:stats.sbom_components,  color:"text-indigo-400" },
                  { label:"Critical CVEs",   value:stats.critical_vulns,   color:stats.critical_vulns>0?"text-red-400":"text-emerald-400" },
                  { label:"SLA Records",     value:stats.sla_records,      color:"text-white/20" },
                  { label:"SLA Breaches",    value:stats.sla_breaches,     color:stats.sla_breaches>0?"text-orange-400":"text-emerald-400" },
                  { label:"Open Incidents",  value:stats.open_incidents,   color:stats.open_incidents>0?"text-red-400":"text-emerald-400" },
                  { label:"Questionnaires",  value:stats.questionnaires,   color:"text-sky-400/50" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[8px] text-white/15 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-orange-400 text-orange-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t}</button>
              ))}
            </div>

            {/* Vendors */}
            {tab==="vendors" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SSMA · Vendor Risk Registry — {vendors.length} vendors</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Vendor (SSMA) — NIST 800-161r1</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={vendorForm.name} onChange={e=>setVendorForm(p=>({...p,name:e.target.value}))}
                      placeholder="Vendor name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400" />
                    <input type="text" value={vendorForm.category} onChange={e=>setVendorForm(p=>({...p,category:e.target.value}))}
                      placeholder="Category (Cloud, Software, Logistics…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={vendorForm.country} onChange={e=>setVendorForm(p=>({...p,country:e.target.value}))}
                      placeholder="Country" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={vendorForm.tier} onChange={e=>setVendorForm(p=>({...p,tier:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {TIERS.map(t=><option key={t} value={t}>Tier {t}</option>)}
                    </select>
                    <select value={vendorForm.criticality} onChange={e=>setVendorForm(p=>({...p,criticality:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CRITS.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <button onClick={addVendor} disabled={!vendorForm.name || !vendorForm.category}
                    className="py-2 px-5 bg-orange-500/10 border border-orange-500/25 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/15 transition-all disabled:opacity-50">
                    Register Vendor (SSMA)
                  </button>
                </div>
                <div className="space-y-2">
                  {vendors.map(v => (
                    <div key={v.vendor_id} className={`border rounded-xl p-4 ${TIER_BORDER[v.tier] ?? "border-white/8"}`}>
                      <div className="flex items-start gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${CRIT_STYLE[v.criticality]}`}>{v.criticality}</span>
                            <span className="text-[9px] font-mono text-white/15">T{v.tier}</span>
                            {v.country && <span className="text-[9px] font-mono text-white/10">{v.country}</span>}
                            {Number(v.critical_vulns)>0 && <span className="text-[9px] font-mono text-red-400/60 ml-auto">{v.critical_vulns} crit CVE</span>}
                          </div>
                          <p className="text-xs font-semibold text-white/60">{v.name}</p>
                          <p className="text-[9px] text-white/20">{v.category}</p>
                          {v.certifications && <p className="text-[8px] text-emerald-400/30 font-mono mt-0.5">{v.certifications}</p>}
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <div className={`text-lg font-bold font-mono ${riskColor(v.risk_score)}`}>{v.risk_score}</div>
                          <div className="flex gap-1">
                            {[20,40,60,80].map(s => (
                              <button key={s} onClick={()=>updateVendorRisk(v.vendor_id,s)}
                                className={`text-[7px] font-mono border border-white/8 px-1 py-0.5 rounded hover:border-orange-500/30 transition-all ${riskColor(s)}`}>{s}</button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SBOM */}
            {tab==="sbom" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SSMB · SBOM Tracker — {sbom.length} components (EO 14028)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register SBOM Component (SSMB)</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={sbomForm.component} onChange={e=>setSbomForm(p=>({...p,component:e.target.value}))}
                      placeholder="Component name (e.g. openssl)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400" />
                    <input type="text" value={sbomForm.version} onChange={e=>setSbomForm(p=>({...p,version:e.target.value}))}
                      placeholder="Version (e.g. 3.0.7)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={sbomForm.license} onChange={e=>setSbomForm(p=>({...p,license:e.target.value}))}
                      placeholder="License (MIT, Apache-2.0…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={sbomForm.vendor_id} onChange={e=>setSbomForm(p=>({...p,vendor_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">No vendor (OSS)</option>
                      {vendors.map(v=><option key={v.vendor_id} value={v.vendor_id}>{v.name}</option>)}
                    </select>
                    <input type="number" value={sbomForm.vulnerabilities} onChange={e=>setSbomForm(p=>({...p,vulnerabilities:e.target.value}))}
                      placeholder="Total CVEs" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="number" value={sbomForm.critical_vulns} onChange={e=>setSbomForm(p=>({...p,critical_vulns:e.target.value}))}
                      placeholder="Critical CVEs" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addSbom} disabled={!sbomForm.component}
                    className="py-2 px-5 bg-orange-500/10 border border-orange-500/25 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/15 transition-all disabled:opacity-50">
                    Register SBOM Component (SSMB) — EO 14028
                  </button>
                </div>
                <div className="space-y-2">
                  {sbom.map(c => (
                    <div key={c.sbom_id} className={`border rounded-xl p-3 flex items-center gap-3 ${Number(c.critical_vulns)>0?"border-red-500/20":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[9px] font-mono text-white/15 border border-white/8 px-1 py-0.5 rounded">{c.license}</span>
                          {c.vendor_name && <span className="text-[9px] font-mono text-white/15">{c.vendor_name}</span>}
                          {Number(c.critical_vulns)>0 && <span className="text-[9px] font-mono text-red-400 ml-auto">{c.critical_vulns} crit</span>}
                          {Number(c.vulnerabilities)>0 && <span className="text-[9px] font-mono text-orange-400/60">{c.vulnerabilities} total CVE</span>}
                        </div>
                        <p className="text-xs font-mono font-semibold text-white/60 mt-0.5">{c.component}{c.version && <span className="text-white/20">@{c.version}</span>}</p>
                      </div>
                    </div>
                  ))}
                  {sbom.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No SBOM components. Register software components above.</div>}
                </div>
              </div>
            )}

            {/* SLA */}
            {tab==="sla" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SSMC · SLA Monitor — {sla.length} records ({sla.filter(s=>s.breach).length} breaches)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Record SLA Measurement (SSMC)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={slaForm.vendor_id} onChange={e=>setSlaForm(p=>({...p,vendor_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select vendor…</option>
                      {vendors.map(v=><option key={v.vendor_id} value={v.vendor_id}>{v.name}</option>)}
                    </select>
                    <input type="text" value={slaForm.metric} onChange={e=>setSlaForm(p=>({...p,metric:e.target.value}))}
                      placeholder="Metric (uptime, MTTR, response_time…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="number" value={slaForm.target} onChange={e=>setSlaForm(p=>({...p,target:e.target.value}))}
                      placeholder="Target value" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400" />
                    <input type="number" value={slaForm.actual} onChange={e=>setSlaForm(p=>({...p,actual:e.target.value}))}
                      placeholder="Actual value" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addSla} disabled={!slaForm.vendor_id || !slaForm.actual}
                    className="py-2 px-5 bg-orange-500/10 border border-orange-500/25 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/15 transition-all disabled:opacity-50">
                    Record SLA (SSMC)
                  </button>
                </div>
                <div className="space-y-2">
                  {sla.map(s => (
                    <div key={s.sla_id} className={`border rounded-xl p-3 flex items-center gap-4 ${s.breach?"border-red-500/25":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          {s.vendor_name && <span className="text-[9px] font-mono text-white/20">{s.vendor_name}</span>}
                          <span className="text-[9px] font-mono text-white/15 border border-white/8 px-1 py-0.5 rounded">{s.period}</span>
                          {s.breach && <span className="text-[9px] font-mono text-red-400 border border-red-500/20 px-1 py-0.5 rounded ml-auto">BREACH</span>}
                        </div>
                        <p className="text-xs font-mono text-white/60">{s.metric}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-sm font-bold font-mono ${s.breach?"text-red-400":"text-emerald-400"}`}>{s.actual}</div>
                        <div className="text-[9px] text-white/15 font-mono">target: {s.target}</div>
                      </div>
                    </div>
                  ))}
                  {sla.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No SLA records. Log your first measurement above.</div>}
                </div>
              </div>
            )}

            {/* Incidents */}
            {tab==="incidents" && (
              <div>
                <p className="text-sm text-white/40 mb-4">SSMD · Supply Chain Incident Log — {incidents.length} incidents</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log SC Incident (SSMD) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={incForm.vendor_id} onChange={e=>setIncForm(p=>({...p,vendor_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select vendor (or unknown)</option>
                      {vendors.map(v=><option key={v.vendor_id} value={v.vendor_id}>{v.name}</option>)}
                    </select>
                    <select value={incForm.severity} onChange={e=>setIncForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {SEV.map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={incForm.title} onChange={e=>setIncForm(p=>({...p,title:e.target.value}))}
                      placeholder="Incident title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-400" />
                    <input type="text" value={incForm.impact} onChange={e=>setIncForm(p=>({...p,impact:e.target.value}))}
                      placeholder="Business impact description" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addIncident} disabled={!incForm.title}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/15 transition-all disabled:opacity-50">
                    Log SC Incident (SSMD) — CRTA-Sealed
                  </button>
                  {incResult && <p className="text-xs text-emerald-400 font-mono">{incResult}</p>}
                </div>
                <div className="space-y-2">
                  {incidents.map(i => (
                    <div key={i.incident_id} className={`border rounded-xl p-4 flex items-start gap-3 ${i.status==="open"?"border-red-500/20":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono ${CRIT_STYLE[i.severity]?.split(" ")[0]??""}`}>{i.severity}</span>
                          <span className={`text-[9px] font-mono ${INC_STATUS[i.status]}`}>{i.status}</span>
                          {i.vendor_name && <span className="text-[9px] font-mono text-white/15">{i.vendor_name}</span>}
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(i.reported_at)}</span>
                        </div>
                        <p className="text-xs font-semibold text-white/60">{i.title}</p>
                      </div>
                      {i.status==="open" && (
                        <button onClick={()=>closeIncident(i.incident_id)}
                          className="shrink-0 text-[8px] font-mono border border-emerald-500/20 text-emerald-400/50 px-2 py-1 rounded hover:bg-emerald-500/10 transition-all">
                          Resolve
                        </button>
                      )}
                    </div>
                  ))}
                  {incidents.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No supply chain incidents logged.</div>}
                </div>
              </div>
            )}

            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-SSM Invention Manifest · GP-NP-178</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["SSMA","GP-#2715","Vendor Risk Registry — 8 seeded vendors tiered 1–4 with risk scores"],
                  ["SSMB","GP-#2716","SBOM Tracker — component inventory CVE counts PURL (EO 14028)"],
                  ["SSMC","GP-#2717","SLA Monitor — metric targets vs actuals, breach detection"],
                  ["SSMD","GP-#2718","Supply Chain Incident Log — CRTA-sealed incident tracking"],
                  ["SSME","GP-#2719","Vendor Questionnaire Engine — VSAQ / SIG / custom frameworks"],
                  ["SSMF","GP-#2720","Stats Engine — avg risk, breach count, critical vuln totals"],
                  ["SSMG","GP-#2721","SCRM Evidence Bundle — CRTA-sealed NIST 800-161r1 pack"],
                  ["SSMH","GP-#2722","Critical Component Mapper — dependency graph Tier-1 components"],
                  ["SSMI","GP-#2723","Open-Source Risk Scanner — license + CVE risk per OSS package"],
                  ["SSMJ","GP-#2724","4th-Party Exposure Tracker — vendor-of-vendor concentration risk"],
                ].map(([id,gp,desc]) => (
                  <div key={`${id}${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-orange-400/60 w-10 shrink-0">{id}</span>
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
