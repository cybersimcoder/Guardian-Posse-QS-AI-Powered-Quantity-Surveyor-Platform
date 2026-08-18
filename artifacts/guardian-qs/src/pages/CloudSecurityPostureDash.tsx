/**
 * FAM-CSP — Cloud Security Posture Dashboard
 * GP-#2775–#2784 · GP-NP-184
 *
 * Multi-cloud asset inventory, misconfiguration findings, IAM policy analyzer,
 * key rotation monitor, CIS benchmark catalog.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_assets:number; exposed_assets:number; unencrypted_assets:number; avg_asset_risk:number; open_findings:number; critical_findings:number; wildcard_policies:number; overdue_key_rotations:number; cis_benchmarks:number; cloud_providers:number; }
interface Asset { asset_id:string; cloud:string; region:string|null; asset_type:string; asset_name:string; public_exposure:boolean; encrypted:boolean; risk_score:number; }
interface Finding { finding_id:string; cloud:string; cis_id:string|null; title:string; severity:string; control_ref:string|null; asset_name:string|null; asset_type:string|null; status:string; detected_at:string; }
interface CisBenchmark { id:string; cloud:string; section:string; title:string; severity:string; control_ref:string; }
interface IamPolicy { policy_id:string; cloud:string; policy_name:string; principal:string|null; is_wildcard:boolean; risk_score:number; }
interface KeyEntry { key_id:string; cloud:string; key_alias:string; last_rotated:string|null; rotation_days:number; is_overdue:boolean; }

const CLOUD_COLOR: Record<string,string> = { AWS:"text-amber-400/70", Azure:"text-blue-400/70", GCP:"text-emerald-400/60", Oracle:"text-red-400/40", IBM:"text-indigo-400/40" };
const SEV_STYLE: Record<string,string> = { critical:"text-red-400 border-red-500/20", high:"text-orange-400 border-orange-500/15", medium:"text-amber-400/60 border-amber-500/10", low:"text-white/20 border-white/8", informational:"text-white/10 border-white/5" };
const riskColor = (r:number) => r>=70?"text-red-400":r>=50?"text-orange-400":r>=30?"text-amber-400":"text-emerald-400";
const fmt = (iso:string) => new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"});
const CLOUD_OPTS = ["AWS","Azure","GCP","Oracle","IBM"];
const ASSET_TYPES = ["S3_BUCKET","EC2_INSTANCE","RDS_INSTANCE","STORAGE_ACCOUNT","VM","BLOB_CONTAINER","GCS_BUCKET","COMPUTE_INSTANCE","CLOUD_SQL","LAMBDA","AKS_CLUSTER","GKE_CLUSTER"];
const TABS = ["assets","findings","iam","keys","cis"] as const;

export default function CloudSecurityPostureDash() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [iam, setIam] = useState<IamPolicy[]>([]);
  const [keys, setKeys] = useState<KeyEntry[]>([]);
  const [benchmarks, setBenchmarks] = useState<CisBenchmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<typeof TABS[number]>("assets");
  const [cloudFilter, setCloudFilter] = useState("");

  const [assetForm, setAssetForm] = useState({ cloud:"AWS", region:"us-east-1", asset_type:"S3_BUCKET", asset_name:"", public_exposure:false, encrypted:true });
  const [findForm, setFindForm] = useState({ cloud:"AWS", cis_id:"", title:"", severity:"high", control_ref:"SC-7" });
  const [iamForm, setIamForm] = useState({ cloud:"AWS", policy_name:"", principal:"", actions_raw:"", resources_raw:"" });
  const [keyForm, setKeyForm] = useState({ cloud:"AWS", key_alias:"", rotation_days:"90" });

  const load = useCallback(async () => {
    try {
      const assetUrl = cloudFilter ? `${BASE}/csp/assets?cloud=${cloudFilter}` : `${BASE}/csp/assets`;
      const [sd,ad,fd,id,kd,cd] = await Promise.all([
        fetch(`${BASE}/csp/stats`).then(r=>r.json()),
        fetch(assetUrl).then(r=>r.json()),
        fetch(`${BASE}/csp/findings`).then(r=>r.json()),
        fetch(`${BASE}/csp/iam`).then(r=>r.json()),
        fetch(`${BASE}/csp/keys`).then(r=>r.json()),
        fetch(`${BASE}/csp/cis`).then(r=>r.json()),
      ]);
      setStats(sd as Stats); setAssets((ad.assets??[]) as Asset[]);
      setFindings((fd.findings??[]) as Finding[]); setIam((id.policies??[]) as IamPolicy[]);
      setKeys((kd.keys??[]) as KeyEntry[]); setBenchmarks((cd.benchmarks??[]) as CisBenchmark[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, [cloudFilter]);
  useEffect(() => { load(); }, [load]);

  const addAsset = async () => {
    if (!assetForm.asset_name) return;
    await fetch(`${BASE}/csp/assets`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(assetForm) });
    setAssetForm(p=>({...p,asset_name:""})); await load();
  };
  const addFinding = async () => {
    if (!findForm.title) return;
    await fetch(`${BASE}/csp/findings`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(findForm) });
    setFindForm(p=>({...p,title:"",cis_id:""})); await load();
  };
  const remediateFinding = async (id:string) => {
    await fetch(`${BASE}/csp/findings/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"remediated"}) });
    await load();
  };
  const addIam = async () => {
    if (!iamForm.policy_name) return;
    const actions = iamForm.actions_raw.split(",").map(s=>s.trim()).filter(Boolean);
    const resources = iamForm.resources_raw.split(",").map(s=>s.trim()).filter(Boolean);
    await fetch(`${BASE}/csp/iam`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({...iamForm,actions,resources}) });
    setIamForm(p=>({...p,policy_name:"",actions_raw:"",resources_raw:""})); await load();
  };
  const addKey = async () => {
    if (!keyForm.key_alias) return;
    await fetch(`${BASE}/csp/keys`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...keyForm,rotation_days:Number(keyForm.rotation_days)}) });
    setKeyForm(p=>({...p,key_alias:""})); await load();
  };

  return (
    <>
      <SiteMeta title="Cloud Security Posture · GP" description="FAM-CSP — CIS Benchmarks AWS/Azure/GCP + NIST SP 800-144 + CSA CCM v4: Multi-cloud asset inventory, misconfiguration scanner, IAM policy analyzer, key rotation monitor." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-CSP · GP-#2775–#2784 · GP-NP-184</p>
          <h1 className="text-2xl font-bold">Cloud Security Posture</h1>
          <p className="text-white/40 text-sm mt-1">CIS Benchmarks AWS/Azure/GCP · NIST SP 800-144 · CSA CCM v4 · FedRAMP Cloud · Asset inventory · Misconfiguration scanner · IAM policy analyzer · Key rotation monitor · CIS benchmark catalog</p>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-cyan-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading cloud posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-2 mb-8">
                {[
                  { label:"Cloud Providers",    value:stats.cloud_providers,      color:"text-white/20" },
                  { label:"CIS Checks",         value:stats.cis_benchmarks,       color:"text-cyan-400/50" },
                  { label:"Assets",             value:stats.total_assets,         color:"text-white/30" },
                  { label:"Exposed",            value:stats.exposed_assets,       color:stats.exposed_assets>0?"text-red-400":"text-emerald-400" },
                  { label:"Unencrypted",        value:stats.unencrypted_assets,   color:stats.unencrypted_assets>0?"text-orange-400":"text-emerald-400" },
                  { label:"Avg Risk",           value:stats.avg_asset_risk,       color:riskColor(stats.avg_asset_risk) },
                  { label:"Open Findings",      value:stats.open_findings,        color:stats.open_findings>0?"text-red-400":"text-emerald-400" },
                  { label:"Critical",           value:stats.critical_findings,    color:stats.critical_findings>0?"text-red-400":"text-emerald-400" },
                  { label:"Wildcard IAM",       value:stats.wildcard_policies,    color:stats.wildcard_policies>0?"text-orange-400":"text-emerald-400" },
                  { label:"Overdue Key Rot.",   value:stats.overdue_key_rotations,color:stats.overdue_key_rotations>0?"text-amber-400":"text-emerald-400" },
                ].map(s=>(
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[8px] text-white/15 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}
            {stats && stats.critical_findings > 0 && (
              <div className="border border-red-500/25 bg-red-500/5 rounded-xl p-3 mb-5">
                <p className="text-xs font-bold text-red-400">⚠ {stats.critical_findings} critical cloud misconfiguration(s) detected — review Findings tab</p>
              </div>
            )}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t=>(
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono uppercase whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-cyan-400 text-cyan-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t}</button>
              ))}
            </div>

            {/* Assets */}
            {tab==="assets" && (
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <p className="text-sm text-white/40">CSPA · Cloud Asset Inventory — {assets.length} assets</p>
                  <select value={cloudFilter} onChange={e=>setCloudFilter(e.target.value)}
                    className="ml-auto bg-white/5 border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none">
                    <option value="">All clouds</option>
                    {CLOUD_OPTS.map(c=><option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Add Cloud Asset (CSPA)</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <select value={assetForm.cloud} onChange={e=>setAssetForm(p=>({...p,cloud:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CLOUD_OPTS.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                    <select value={assetForm.asset_type} onChange={e=>setAssetForm(p=>({...p,asset_type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ASSET_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={assetForm.asset_name} onChange={e=>setAssetForm(p=>({...p,asset_name:e.target.value}))}
                      placeholder="Asset name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <input type="text" value={assetForm.region} onChange={e=>setAssetForm(p=>({...p,region:e.target.value}))}
                      placeholder="Region" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <label className="flex items-center gap-2 text-xs text-white/40 cursor-pointer">
                      <input type="checkbox" checked={assetForm.public_exposure} onChange={e=>setAssetForm(p=>({...p,public_exposure:e.target.checked}))} className="accent-red-400" />Publicly exposed
                    </label>
                    <label className="flex items-center gap-2 text-xs text-white/40 cursor-pointer">
                      <input type="checkbox" checked={assetForm.encrypted} onChange={e=>setAssetForm(p=>({...p,encrypted:e.target.checked}))} className="accent-emerald-400" />Encrypted at rest
                    </label>
                  </div>
                  <button onClick={addAsset} disabled={!assetForm.asset_name}
                    className="py-2 px-5 bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/15 transition-all disabled:opacity-50">
                    Add Asset (CSPA) — CIS Control 1
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {assets.map(a=>(
                    <div key={a.asset_id} className={`border rounded-xl p-3 ${a.public_exposure?"border-red-500/20":"border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono ${CLOUD_COLOR[a.cloud]??""}`}>{a.cloud}</span>
                        <span className="text-[9px] font-mono text-white/15">{a.asset_type.replace(/_/g," ")}</span>
                        <span className={`text-[9px] font-bold font-mono ml-auto ${riskColor(a.risk_score)}`}>{a.risk_score}</span>
                      </div>
                      <p className="text-xs font-mono font-semibold text-white/60">{a.asset_name}</p>
                      <div className="flex gap-2 mt-1">
                        {a.public_exposure && <span className="text-[8px] font-mono text-red-400/60">PUBLIC</span>}
                        {!a.encrypted && <span className="text-[8px] font-mono text-orange-400/60">UNENCRYPTED</span>}
                        {a.region && <span className="text-[8px] font-mono text-white/10">{a.region}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Findings */}
            {tab==="findings" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CSPB · Misconfiguration Findings — {findings.length} findings ({findings.filter(f=>f.status==="open").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Finding (CSPB) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={findForm.cloud} onChange={e=>setFindForm(p=>({...p,cloud:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CLOUD_OPTS.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                    <select value={findForm.severity} onChange={e=>setFindForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["informational","low","medium","high","critical"].map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={findForm.cis_id} onChange={e=>setFindForm(p=>({...p,cis_id:e.target.value}))}
                      placeholder="CIS ID (e.g. CIS-2.1.1)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={findForm.control_ref} onChange={e=>setFindForm(p=>({...p,control_ref:e.target.value}))}
                      placeholder="Control ref (e.g. SC-7)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={findForm.title} onChange={e=>setFindForm(p=>({...p,title:e.target.value}))}
                      placeholder="Finding title" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                  </div>
                  <button onClick={addFinding} disabled={!findForm.title}
                    className="py-2 px-5 bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/15 transition-all disabled:opacity-50">
                    Log Finding (CSPB) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {findings.map(f=>(
                    <div key={f.finding_id} className={`border rounded-xl p-3 flex items-start gap-3 ${f.status==="open"?SEV_STYLE[f.severity]?.split(" ")[1]??"":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[f.severity]}`}>{f.severity}</span>
                          <span className={`text-[9px] font-mono ${CLOUD_COLOR[f.cloud]??""}`}>{f.cloud}</span>
                          {f.cis_id && <span className="text-[9px] font-mono text-white/15">{f.cis_id}</span>}
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(f.detected_at)}</span>
                        </div>
                        <p className="text-xs text-white/60">{f.title}</p>
                        {f.control_ref && <p className="text-[8px] font-mono text-white/15">{f.control_ref}</p>}
                      </div>
                      {f.status==="open" && <button onClick={()=>remediateFinding(f.finding_id)}
                        className="shrink-0 text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-1.5 py-0.5 rounded hover:bg-emerald-500/8 transition-all">Remediate</button>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* IAM */}
            {tab==="iam" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CSPC · IAM Policy Analyzer — {iam.length} policies ({iam.filter(p=>p.is_wildcard).length} wildcards)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Analyze IAM Policy (CSPC) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={iamForm.cloud} onChange={e=>setIamForm(p=>({...p,cloud:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CLOUD_OPTS.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                    <input type="text" value={iamForm.policy_name} onChange={e=>setIamForm(p=>({...p,policy_name:e.target.value}))}
                      placeholder="Policy name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <input type="text" value={iamForm.principal} onChange={e=>setIamForm(p=>({...p,principal:e.target.value}))}
                      placeholder="Principal (arn:aws:iam::…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={iamForm.actions_raw} onChange={e=>setIamForm(p=>({...p,actions_raw:e.target.value}))}
                      placeholder="Actions (comma-sep, e.g. s3:*,ec2:Describe*)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={iamForm.resources_raw} onChange={e=>setIamForm(p=>({...p,resources_raw:e.target.value}))}
                      placeholder="Resources (comma-sep, e.g. arn:aws:s3:::*)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addIam} disabled={!iamForm.policy_name}
                    className="py-2 px-5 bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/15 transition-all disabled:opacity-50">
                    Analyze Policy (CSPC) — Auto-wildcard detection, CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {iam.map(p=>(
                    <div key={p.policy_id} className={`border rounded-xl p-3 flex items-center gap-3 ${p.is_wildcard?"border-orange-500/25":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[9px] font-mono ${CLOUD_COLOR[p.cloud]??""}`}>{p.cloud}</span>
                          {p.is_wildcard && <span className="text-[9px] font-mono text-orange-400 border border-orange-500/25 px-1.5 py-0.5 rounded">WILDCARD</span>}
                          <span className={`text-[9px] font-bold font-mono ml-auto ${riskColor(p.risk_score)}`}>{p.risk_score}</span>
                        </div>
                        <p className="text-xs font-mono text-white/60">{p.policy_name}</p>
                        {p.principal && <p className="text-[9px] font-mono text-white/15 truncate">{p.principal}</p>}
                      </div>
                    </div>
                  ))}
                  {iam.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No IAM policies analyzed. Add one above.</div>}
                </div>
              </div>
            )}

            {/* Keys */}
            {tab==="keys" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CSPD · Key Rotation Monitor — {keys.length} keys ({keys.filter(k=>k.is_overdue).length} overdue)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Key (CSPD)</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <select value={keyForm.cloud} onChange={e=>setKeyForm(p=>({...p,cloud:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CLOUD_OPTS.map(c=><option key={c} value={c}>{c}</option>)}
                    </select>
                    <input type="text" value={keyForm.key_alias} onChange={e=>setKeyForm(p=>({...p,key_alias:e.target.value}))}
                      placeholder="Key alias / KMS ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <input type="number" value={keyForm.rotation_days} onChange={e=>setKeyForm(p=>({...p,rotation_days:e.target.value}))}
                      placeholder="Rotation window (days)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addKey} disabled={!keyForm.key_alias}
                    className="py-2 px-5 bg-cyan-500/10 border border-cyan-500/25 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/15 transition-all disabled:opacity-50">
                    Register Key (CSPD) — Auto-overdue detection
                  </button>
                </div>
                <div className="space-y-2">
                  {keys.map(k=>(
                    <div key={k.key_id} className={`border rounded-xl p-3 flex items-center gap-3 ${k.is_overdue?"border-orange-500/25":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[9px] font-mono ${CLOUD_COLOR[k.cloud]??""}`}>{k.cloud}</span>
                          {k.is_overdue && <span className="text-[9px] font-mono text-orange-400 border border-orange-500/20 px-1.5 py-0.5 rounded">OVERDUE</span>}
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{k.rotation_days}d window</span>
                        </div>
                        <p className="text-xs font-mono text-white/60">{k.key_alias}</p>
                        <p className="text-[9px] font-mono text-white/15">Last rotated: {k.last_rotated ? new Date(k.last_rotated).toLocaleDateString() : "Never"}</p>
                      </div>
                    </div>
                  ))}
                  {keys.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No keys registered. Add one above.</div>}
                </div>
              </div>
            )}

            {/* CIS */}
            {tab==="cis" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CSPE · CIS Benchmark Catalog — {benchmarks.length} checks (AWS/Azure/GCP)</p>
                <div className="space-y-1.5">
                  {(["AWS","Azure","GCP"] as const).map(cloud=>(
                    <div key={cloud} className="mb-4">
                      <p className={`text-[10px] font-mono uppercase tracking-widest mb-2 ${CLOUD_COLOR[cloud]}`}>{cloud} Benchmarks</p>
                      <div className="space-y-1.5">
                        {benchmarks.filter(b=>b.cloud===cloud).map(b=>(
                          <div key={b.id} className={`border rounded-xl p-3 flex items-center gap-3 ${SEV_STYLE[b.severity]?.split(" ")[1]??"border-white/8"}`}>
                            <span className="text-[9px] font-mono text-white/20 w-16 shrink-0">{b.id}</span>
                            <span className="text-[9px] font-mono text-white/10 w-16 shrink-0">{b.section}</span>
                            <span className="text-xs text-white/50 flex-1">{b.title}</span>
                            <span className={`text-[9px] font-mono shrink-0 ${SEV_STYLE[b.severity]?.split(" ")[0]??""}`}>{b.severity}</span>
                            <span className="text-[9px] font-mono text-white/10 shrink-0">{b.control_ref}</span>
                          </div>
                        ))}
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
