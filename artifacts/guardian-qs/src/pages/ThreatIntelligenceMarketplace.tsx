/**
 * FAM-TIM — Threat Intelligence Marketplace Dashboard
 * GP-#2785–#2794 · GP-NP-185
 *
 * Feed registry, IOC ingestion, correlation engine, sharing hub, IOC lifecycle.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_feeds:number; active_feeds:number; avg_reliability:number; total_iocs:number; live_iocs:number; high_conf_iocs:number; correlations:number; shares:number; ioc_types:number; threat_types:number; }
interface Feed { feed_id:string; name:string; provider:string; type:string; format:string; frequency:string; reliability:number; active:boolean; ioc_count:number; last_pulled:string|null; }
interface IOC { ioc_id:string; type:string; value:string; source:string|null; threat:string|null; confidence:number; ttl_days:number; expires_at:string|null; share_level:string; is_expired:boolean; created_at:string; }
interface Correlation { corr_id:string; ioc_a_value:string; ioc_a_type:string; ioc_b_value:string; ioc_b_type:string; relationship:string; confidence:number; threat_actor:string|null; }
interface ShareRecord { share_id:string; ioc_value:string; ioc_type:string; threat:string|null; shared_with:string; format:string; tlp_level:string; shared_at:string; }

const TLP_COLOR: Record<string,string> = { TLP_WHITE:"text-white/40",TLP_GREEN:"text-emerald-400",TLP_AMBER:"text-amber-400",TLP_RED:"text-red-400" };
const CONF_COLOR = (c:number) => c>=90?"text-emerald-400":c>=70?"text-sky-400/60":c>=50?"text-amber-400/60":"text-white/20";
const IOC_TYPE_COLOR: Record<string,string> = { IP:"text-sky-400/70",DOMAIN:"text-purple-400/70",URL:"text-orange-400/60",SHA256:"text-emerald-400/50",MD5:"text-emerald-400/40",EMAIL:"text-indigo-400/60",CVE:"text-red-400/70",ASN:"text-white/30",CIDR:"text-sky-400/40",CERT:"text-white/20" };
const fmt = (iso:string|null) => iso ? new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"}) : "—";
const IOC_TYPES = ["IP","DOMAIN","URL","SHA256","MD5","EMAIL","CVE","ASN","CIDR","CERT"];
const THREAT_TYPES = ["malware_c2","phishing","ransomware","malware_dl","spearphish","exploitation","scanner","APT_C2","botnet","cryptominer"];
const TLP_LEVELS = ["TLP_WHITE","TLP_GREEN","TLP_AMBER","TLP_RED"];
const FORMATS = ["STIX_2.1","MISP","CSV","JSON","PDF"];
const TABS = ["feeds","iocs","correlations","sharing"] as const;

export default function ThreatIntelligenceMarketplace() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [feeds, setFeeds] = useState<Feed[]>([]);
  const [iocs, setIocs] = useState<IOC[]>([]);
  const [correlations, setCorrelations] = useState<Correlation[]>([]);
  const [shares, setShares] = useState<ShareRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<typeof TABS[number]>("feeds");
  const [iocTypeFilter, setIocTypeFilter] = useState("");
  const [iocThreatFilter, setIocThreatFilter] = useState("");

  const [iocForm, setIocForm] = useState({ type:"IP", value:"", source:"", feed_id:"", threat:"malware_c2", confidence:"70", ttl_days:"30", share_level:"TLP_WHITE" });
  const [corrForm, setCorrForm] = useState({ ioc_id_a:"", ioc_id_b:"", relationship:"related-to", confidence:"70", threat_actor:"" });
  const [shareForm, setShareForm] = useState({ ioc_id:"", shared_with:"", format:"STIX_2.1", tlp_level:"TLP_WHITE", shared_by:"" });
  const [expiredResult, setExpiredResult] = useState<number|null>(null);

  const load = useCallback(async () => {
    try {
      let iocUrl = `${BASE}/tim/iocs`;
      const params: string[] = [];
      if (iocTypeFilter) params.push(`type=${iocTypeFilter}`);
      if (iocThreatFilter) params.push(`threat=${iocThreatFilter}`);
      if (params.length) iocUrl += "?" + params.join("&");
      const [sd,fd,id,cd,shd] = await Promise.all([
        fetch(`${BASE}/tim/stats`).then(r=>r.json()),
        fetch(`${BASE}/tim/feeds`).then(r=>r.json()),
        fetch(iocUrl).then(r=>r.json()),
        fetch(`${BASE}/tim/correlations`).then(r=>r.json()),
        fetch(`${BASE}/tim/sharing`).then(r=>r.json()),
      ]);
      setStats(sd as Stats); setFeeds((fd.feeds??[]) as Feed[]);
      setIocs((id.iocs??[]) as IOC[]); setCorrelations((cd.correlations??[]) as Correlation[]);
      setShares((shd.shares??[]) as ShareRecord[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, [iocTypeFilter,iocThreatFilter]);
  useEffect(() => { load(); }, [load]);

  const toggleFeed = async (id:string, active:boolean) => {
    await fetch(`${BASE}/tim/feeds/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({active}) });
    await load();
  };
  const ingestIoc = async () => {
    if (!iocForm.type||!iocForm.value) return;
    await fetch(`${BASE}/tim/iocs`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...iocForm,confidence:Number(iocForm.confidence),ttl_days:Number(iocForm.ttl_days),feed_id:iocForm.feed_id||null}) });
    setIocForm(p=>({...p,value:"",source:""})); await load();
  };
  const addCorr = async () => {
    if (!corrForm.ioc_id_a||!corrForm.ioc_id_b||!corrForm.relationship) return;
    await fetch(`${BASE}/tim/correlations`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...corrForm,confidence:Number(corrForm.confidence),threat_actor:corrForm.threat_actor||null}) });
    setCorrForm(p=>({...p,ioc_id_a:"",ioc_id_b:"",threat_actor:""})); await load();
  };
  const shareIoc = async () => {
    if (!shareForm.ioc_id||!shareForm.shared_with) return;
    await fetch(`${BASE}/tim/sharing`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(shareForm) });
    setShareForm(p=>({...p,ioc_id:"",shared_with:""})); await load();
  };
  const expireIocs = async () => {
    const r = await fetch(`${BASE}/tim/iocs/expire`,{ method:"POST" }).then(d=>d.json()) as {expired:number};
    setExpiredResult(r.expired); await load();
  };

  const relOpts = ["related-to","indicates","mitigates","uses","based-on","attributed-to","targets"];
  const reliabilityColor = (r:number) => r>=90?"text-emerald-400":r>=75?"text-sky-400/60":r>=60?"text-amber-400":"text-red-400/60";

  return (
    <>
      <SiteMeta title="Threat Intelligence Marketplace · GP" description="FAM-TIM — STIX 2.1 + TAXII 2.1 + MISP + NIST SP 800-150: Feed registry, IOC ingestion, correlation engine, community sharing hub, IOC lifecycle management." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-TIM · GP-#2785–#2794 · GP-NP-185</p>
          <h1 className="text-2xl font-bold">Threat Intelligence Marketplace</h1>
          <p className="text-white/40 text-sm mt-1">STIX 2.1 · TAXII 2.1 · MISP Core Format · TLP Protocol · NIST SP 800-150 · 8 seeded feeds · IOC ingestion · Correlation engine · Community sharing · TTL lifecycle · IOC expiry</p>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-rose-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading threat intelligence…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-2 mb-8">
                {[
                  { label:"Total Feeds",   value:stats.total_feeds,     color:"text-white/30" },
                  { label:"Active Feeds",  value:stats.active_feeds,    color:"text-emerald-400" },
                  { label:"Avg Reliab.",   value:stats.avg_reliability,  color:reliabilityColor(stats.avg_reliability) },
                  { label:"Total IOCs",    value:stats.total_iocs,       color:"text-white/20" },
                  { label:"Live IOCs",     value:stats.live_iocs,        color:"text-sky-400/60" },
                  { label:"High-Conf IOCs",value:stats.high_conf_iocs,   color:"text-emerald-400/60" },
                  { label:"Correlations",  value:stats.correlations,     color:"text-purple-400/50" },
                  { label:"Shares",        value:stats.shares,           color:"text-indigo-400/40" },
                  { label:"IOC Types",     value:stats.ioc_types,        color:"text-white/15" },
                  { label:"Threat Types",  value:stats.threat_types,     color:"text-white/10" },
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
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-rose-400 text-rose-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t}</button>
              ))}
            </div>

            {/* Feeds */}
            {tab==="feeds" && (
              <div>
                <p className="text-sm text-white/40 mb-4">TIMA · Feed Registry — {feeds.length} feeds ({feeds.filter(f=>f.active).length} active)</p>
                <div className="space-y-2">
                  {feeds.map(f=>(
                    <div key={f.feed_id} className={`border rounded-xl p-4 flex items-center gap-3 ${f.active?"border-white/8":"border-white/5 opacity-50"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[9px] font-mono text-white/20">{f.type}</span>
                          <span className="text-[9px] font-mono text-white/10">{f.format}</span>
                          <span className="text-[9px] font-mono text-white/10">{f.frequency}</span>
                          <span className={`text-[9px] font-bold font-mono ml-auto ${reliabilityColor(f.reliability)}`}>{f.reliability}%</span>
                        </div>
                        <p className="text-xs font-semibold text-white/60">{f.name}</p>
                        <div className="flex gap-2 text-[8px] font-mono text-white/15 mt-0.5">
                          <span>{f.provider}</span>
                          <span>{f.ioc_count} IOCs</span>
                          {f.last_pulled && <span>last pulled {new Date(f.last_pulled).toLocaleDateString()}</span>}
                        </div>
                      </div>
                      <button onClick={()=>toggleFeed(f.feed_id,!f.active)}
                        className={`shrink-0 text-[7px] font-mono border px-2 py-0.5 rounded transition-all ${f.active?"border-red-500/15 text-red-400/40 hover:bg-red-500/8":"border-emerald-500/15 text-emerald-400/40 hover:bg-emerald-500/8"}`}>
                        {f.active?"Disable":"Enable"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* IOCs */}
            {tab==="iocs" && (
              <div>
                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  <p className="text-sm text-white/40">TIMB · IOC Repository — {iocs.length} live IOCs</p>
                  <select value={iocTypeFilter} onChange={e=>setIocTypeFilter(e.target.value)}
                    className="ml-auto bg-white/5 border border-white/15 rounded-lg px-2 py-1 text-xs text-white focus:outline-none">
                    <option value="">All types</option>
                    {IOC_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                  </select>
                  <select value={iocThreatFilter} onChange={e=>setIocThreatFilter(e.target.value)}
                    className="bg-white/5 border border-white/15 rounded-lg px-2 py-1 text-xs text-white focus:outline-none">
                    <option value="">All threats</option>
                    {THREAT_TYPES.map(t=><option key={t} value={t}>{t.replace(/_/g," ")}</option>)}
                  </select>
                  <button onClick={expireIocs}
                    className="text-[9px] font-mono border border-white/10 text-white/20 px-2 py-1 rounded hover:text-white/40 transition-all">
                    Expire Stale IOCs
                  </button>
                  {expiredResult !== null && <span className="text-[8px] font-mono text-emerald-400/50">{expiredResult} expired</span>}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Ingest IOC (TIMB) — CRTA-Sealed, TTL Lifecycle</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <select value={iocForm.type} onChange={e=>setIocForm(p=>({...p,type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {IOC_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={iocForm.value} onChange={e=>setIocForm(p=>({...p,value:e.target.value}))}
                      placeholder="IOC value (IP/domain/hash/URL…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-rose-400 col-span-2" />
                    <select value={iocForm.threat} onChange={e=>setIocForm(p=>({...p,threat:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {THREAT_TYPES.map(t=><option key={t} value={t}>{t.replace(/_/g," ")}</option>)}
                    </select>
                    <select value={iocForm.share_level} onChange={e=>setIocForm(p=>({...p,share_level:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {TLP_LEVELS.map(l=><option key={l} value={l}>{l.replace("_"," ")}</option>)}
                    </select>
                    <select value={iocForm.feed_id} onChange={e=>setIocForm(p=>({...p,feed_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">No feed</option>
                      {feeds.map(f=><option key={f.feed_id} value={f.feed_id}>{f.name}</option>)}
                    </select>
                    <input type="text" value={iocForm.source} onChange={e=>setIocForm(p=>({...p,source:e.target.value}))}
                      placeholder="Source name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="number" value={iocForm.confidence} min={0} max={100} onChange={e=>setIocForm(p=>({...p,confidence:e.target.value}))}
                      placeholder="Confidence 0–100" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="number" value={iocForm.ttl_days} onChange={e=>setIocForm(p=>({...p,ttl_days:e.target.value}))}
                      placeholder="TTL (days)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={ingestIoc} disabled={!iocForm.value}
                    className="py-2 px-5 bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-mono rounded-lg hover:bg-rose-500/15 transition-all disabled:opacity-50">
                    Ingest IOC (TIMB) — CRTA-Sealed + TTL Expiry
                  </button>
                </div>
                <div className="space-y-1.5">
                  {iocs.slice(0,50).map(i=>(
                    <div key={i.ioc_id} className={`border rounded-xl p-3 flex items-center gap-3 ${i.is_expired?"opacity-30 border-white/4":"border-white/8"}`}>
                      <span className={`text-[9px] font-mono shrink-0 ${IOC_TYPE_COLOR[i.type]??""}`}>{i.type}</span>
                      <span className="text-xs font-mono text-white/50 flex-1 truncate">{i.value}</span>
                      {i.threat && <span className="text-[8px] font-mono text-white/15 shrink-0 truncate max-w-[100px]">{i.threat.replace(/_/g," ")}</span>}
                      <span className={`text-[9px] font-bold font-mono shrink-0 ${CONF_COLOR(i.confidence)}`}>{i.confidence}%</span>
                      <span className={`text-[9px] font-mono shrink-0 ${TLP_COLOR[i.share_level]}`}>{i.share_level.replace("_"," ")}</span>
                      <span className="text-[8px] font-mono text-white/10 shrink-0">{i.ttl_days}d TTL</span>
                    </div>
                  ))}
                  {iocs.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No live IOCs. Ingest one above.</div>}
                </div>
              </div>
            )}

            {/* Correlations */}
            {tab==="correlations" && (
              <div>
                <p className="text-sm text-white/40 mb-4">TIMC · Correlation Engine — {correlations.length} correlations</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Link IOCs (TIMC) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={corrForm.ioc_id_a} onChange={e=>setCorrForm(p=>({...p,ioc_id_a:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">IOC A…</option>
                      {iocs.map(i=><option key={i.ioc_id} value={i.ioc_id}>{i.type}: {i.value.slice(0,30)}</option>)}
                    </select>
                    <select value={corrForm.ioc_id_b} onChange={e=>setCorrForm(p=>({...p,ioc_id_b:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">IOC B…</option>
                      {iocs.map(i=><option key={i.ioc_id} value={i.ioc_id}>{i.type}: {i.value.slice(0,30)}</option>)}
                    </select>
                    <select value={corrForm.relationship} onChange={e=>setCorrForm(p=>({...p,relationship:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {relOpts.map(r=><option key={r} value={r}>{r}</option>)}
                    </select>
                    <input type="text" value={corrForm.threat_actor} onChange={e=>setCorrForm(p=>({...p,threat_actor:e.target.value}))}
                      placeholder="Threat actor (e.g. APT29, Lazarus)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="number" value={corrForm.confidence} min={0} max={100} onChange={e=>setCorrForm(p=>({...p,confidence:e.target.value}))}
                      placeholder="Confidence 0–100" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addCorr} disabled={!corrForm.ioc_id_a||!corrForm.ioc_id_b}
                    className="py-2 px-5 bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-mono rounded-lg hover:bg-rose-500/15 transition-all disabled:opacity-50">
                    Correlate IOCs (TIMC) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {correlations.map(c=>(
                    <div key={c.corr_id} className="border border-white/8 rounded-xl p-3 flex items-center gap-2">
                      <span className={`text-[9px] font-mono ${IOC_TYPE_COLOR[c.ioc_a_type]??""}`}>{c.ioc_a_type}</span>
                      <span className="text-xs font-mono text-white/40 truncate max-w-[120px]">{c.ioc_a_value}</span>
                      <span className="text-[9px] font-mono text-purple-400/50 shrink-0">—{c.relationship}→</span>
                      <span className={`text-[9px] font-mono ${IOC_TYPE_COLOR[c.ioc_b_type]??""}`}>{c.ioc_b_type}</span>
                      <span className="text-xs font-mono text-white/40 truncate max-w-[120px] flex-1">{c.ioc_b_value}</span>
                      {c.threat_actor && <span className="text-[8px] font-mono text-red-400/40 shrink-0">{c.threat_actor}</span>}
                      <span className={`text-[9px] font-bold font-mono shrink-0 ${CONF_COLOR(c.confidence)}`}>{c.confidence}%</span>
                    </div>
                  ))}
                  {correlations.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No correlations. Ingest IOCs first, then link them.</div>}
                </div>
              </div>
            )}

            {/* Sharing */}
            {tab==="sharing" && (
              <div>
                <p className="text-sm text-white/40 mb-4">TIMD · Community Sharing Hub — {shares.length} shares (STIX 2.1 + TLP)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Share IOC (TIMD) — STIX 2.1 Export, CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={shareForm.ioc_id} onChange={e=>setShareForm(p=>({...p,ioc_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select IOC…</option>
                      {iocs.map(i=><option key={i.ioc_id} value={i.ioc_id}>{i.type}: {i.value.slice(0,30)}</option>)}
                    </select>
                    <input type="text" value={shareForm.shared_with} onChange={e=>setShareForm(p=>({...p,shared_with:e.target.value}))}
                      placeholder="Share with (org name, ISAC, partner…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-rose-400" />
                    <select value={shareForm.format} onChange={e=>setShareForm(p=>({...p,format:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {FORMATS.map(f=><option key={f} value={f}>{f}</option>)}
                    </select>
                    <select value={shareForm.tlp_level} onChange={e=>setShareForm(p=>({...p,tlp_level:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {TLP_LEVELS.map(l=><option key={l} value={l}>{l.replace("_"," ")}</option>)}
                    </select>
                    <input type="text" value={shareForm.shared_by} onChange={e=>setShareForm(p=>({...p,shared_by:e.target.value}))}
                      placeholder="Shared by (analyst name)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={shareIoc} disabled={!shareForm.ioc_id||!shareForm.shared_with}
                    className="py-2 px-5 bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs font-mono rounded-lg hover:bg-rose-500/15 transition-all disabled:opacity-50">
                    Share IOC (TIMD) — STIX 2.1 Bundle, CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {shares.map(s=>(
                    <div key={s.share_id} className="border border-white/8 rounded-xl p-3 flex items-center gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className={`text-[9px] font-mono ${IOC_TYPE_COLOR[s.ioc_type]??""}`}>{s.ioc_type}</span>
                          <span className={`text-[9px] font-mono ${TLP_COLOR[s.tlp_level]}`}>{s.tlp_level.replace("_"," ")}</span>
                          <span className="text-[9px] font-mono text-white/15">{s.format}</span>
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(s.shared_at)}</span>
                        </div>
                        <p className="text-xs text-white/40 truncate">{s.ioc_value.slice(0,50)}</p>
                        <p className="text-[9px] text-white/20">→ {s.shared_with}</p>
                      </div>
                    </div>
                  ))}
                  {shares.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No shares recorded. Ingest IOCs first, then share.</div>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
