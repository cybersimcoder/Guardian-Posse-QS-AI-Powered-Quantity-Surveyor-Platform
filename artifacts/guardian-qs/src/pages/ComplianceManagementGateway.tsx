/**
 * FAM-CMG — Compliance Management Gateway Dashboard
 * GP-#2755–#2764 · GP-NP-182
 *
 * Multi-framework control registry, evidence collector, gap analysis,
 * attestation workflow, readiness scorecard.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_controls:number; implemented:number; failed_controls:number; avg_control_score:number; evidence_items:number; open_findings:number; critical_findings:number; attestations:number; signed_attestations:number; frameworks_tracked:number; }
interface Framework { id:string; name:string; controls:number; domain:string; }
interface Control { control_id:string; ref:string; framework:string; title:string; family:string|null; weight:number; status:string; owner:string|null; evidence_count:number; score:number|null; }
interface Finding { finding_id:string; ref:string|null; framework:string|null; control_title:string|null; title:string; severity:string; gap:string|null; status:string; due_date:string|null; }
interface Attestation { att_id:string; framework:string; attested_by:string; scope:string|null; period:string|null; score:number|null; status:string; created_at:string; }
interface Scorecard { framework:string; total:number; done:number; failed:number; avg_score:number|null; has_evidence:number; readiness_pct:number; framework_meta?:Framework; }

const SEV_STYLE: Record<string,string> = { critical:"text-red-400 border-red-500/20", high:"text-orange-400 border-orange-500/15", medium:"text-amber-400/60 border-amber-500/10", low:"text-white/20 border-white/8", informational:"text-white/10 border-white/5" };
const STATUS_COLOR: Record<string,string> = { not_started:"text-white/20",in_progress:"text-amber-400",implemented:"text-sky-400",tested:"text-emerald-400",failed:"text-red-400",not_applicable:"text-white/10" };
const ATT_STATUS: Record<string,string> = { draft:"text-white/20",pending:"text-amber-400",signed:"text-emerald-400",revoked:"text-red-400/40" };
const FIND_STATUS: Record<string,string> = { open:"text-red-400",in_progress:"text-amber-400",remediated:"text-emerald-400",accepted_risk:"text-white/30",closed:"text-white/10" };
const fmt = (iso:string|null) => iso ? new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"}) : "—";
const fmtDate = (iso:string|null) => iso ? new Date(iso).toLocaleDateString() : "—";
const scoreColor = (s:number|null) => s===null?"text-white/15":s>=80?"text-emerald-400":s>=60?"text-amber-400":s>=40?"text-orange-400":"text-red-400";
const CTRL_STATUSES = ["not_started","in_progress","implemented","tested","failed","not_applicable"];
const EV_TYPES = ["document","screenshot","log","policy","interview","test_result","configuration"];
const FIND_SEVS = ["informational","low","medium","high","critical"];
const ATT_STATUSES = ["draft","pending","signed","revoked"];

export default function ComplianceManagementGateway() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [frameworks, setFrameworks] = useState<Framework[]>([]);
  const [controls, setControls] = useState<Control[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [attestations, setAttestations] = useState<Attestation[]>([]);
  const [scorecard, setScorecard] = useState<Scorecard[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"scorecard"|"controls"|"findings"|"attestations">("scorecard");
  const [fwFilter, setFwFilter] = useState("");

  const [evForm, setEvForm] = useState({ control_id:"", title:"", type:"document", collected_by:"" });
  const [findForm, setFindForm] = useState({ control_id:"", title:"", severity:"high", gap:"", remediation:"" });
  const [attForm, setAttForm] = useState({ framework:"FedRAMP", attested_by:"", scope:"", period:"" });
  const [findResult, setFindResult] = useState<string|null>(null);

  const load = useCallback(async () => {
    try {
      const url = fwFilter ? `${BASE}/cmg/controls?framework=${fwFilter}` : `${BASE}/cmg/controls`;
      const [sd,fd,cd,find,att,sc] = await Promise.all([
        fetch(`${BASE}/cmg/stats`).then(r=>r.json()),
        fetch(`${BASE}/cmg/frameworks`).then(r=>r.json()),
        fetch(url).then(r=>r.json()),
        fetch(`${BASE}/cmg/findings`).then(r=>r.json()),
        fetch(`${BASE}/cmg/attestations`).then(r=>r.json()),
        fetch(`${BASE}/cmg/scorecard`).then(r=>r.json()),
      ]);
      setStats(sd as Stats);
      setFrameworks((fd.frameworks??[]) as Framework[]);
      setControls((cd.controls??[]) as Control[]);
      setFindings((find.findings??[]) as Finding[]);
      setAttestations((att.attestations??[]) as Attestation[]);
      setScorecard((sc.scorecard??[]) as Scorecard[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, [fwFilter]);
  useEffect(() => { load(); }, [load]);

  const updateControl = async (id:string, status:string, score?:number) => {
    await fetch(`${BASE}/cmg/controls/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status,score}) });
    await load();
  };
  const addEvidence = async () => {
    if (!evForm.control_id || !evForm.title) return;
    await fetch(`${BASE}/cmg/evidence`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(evForm) });
    setEvForm(p=>({...p,title:"",collected_by:""})); await load();
  };
  const addFinding = async () => {
    if (!findForm.title) return;
    const r = await fetch(`${BASE}/cmg/findings`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...findForm,control_id:findForm.control_id||null}) }).then(d=>d.json()) as {finding?:{finding_id:string}};
    setFindResult(r.finding?.finding_id??null); await load();
  };
  const remediateFinding = async (id:string) => {
    await fetch(`${BASE}/cmg/findings/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"remediated"}) });
    await load();
  };
  const attest = async () => {
    if (!attForm.framework || !attForm.attested_by) return;
    await fetch(`${BASE}/cmg/attestations`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(attForm) });
    setAttForm(p=>({...p,attested_by:""})); await load();
  };
  const signAtt = async (id:string) => {
    await fetch(`${BASE}/cmg/attestations/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"signed"}) });
    await load();
  };

  const TABS = ["scorecard","controls","findings","attestations"] as const;
  const readinessRing = stats ? Math.round(stats.implemented / Math.max(1, stats.total_controls) * 100) : 0;
  const ringColor = readinessRing>=80?"#34d399":readinessRing>=60?"#fbbf24":"#f87171";
  const r=36, circ=2*Math.PI*r, dash=circ*readinessRing/100;

  return (
    <>
      <SiteMeta title="Compliance Management Gateway · GP" description="FAM-CMG — NIST SP 800-53A Rev5 + FedRAMP + SOC2 + ISO 27001:2022 + CMMC 2.0: Multi-framework control registry, evidence collector, gap analysis, attestation workflow." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-CMG · GP-#2755–#2764 · GP-NP-182</p>
          <h1 className="text-2xl font-bold">Compliance Management Gateway</h1>
          <p className="text-white/40 text-sm mt-1">NIST SP 800-53A Rev5 · FedRAMP Moderate · SOC 2 Type II · ISO 27001:2022 · CMMC 2.0 · PCI DSS v4.0 · 8 frameworks · Control registry · Evidence collector · Gap analysis · Attestation workflow · Readiness scorecard</p>
        </div>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-teal-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading compliance posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="flex gap-4 mb-8">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 flex flex-col items-center justify-center w-36 shrink-0">
                  <svg width="88" height="88" className="-rotate-90">
                    <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
                    <circle cx="44" cy="44" r={r} fill="none" stroke={ringColor} strokeWidth="8"
                      strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" style={{transition:"stroke-dasharray .6s ease"}} />
                  </svg>
                  <p className="text-lg font-bold font-mono -mt-2" style={{color:ringColor}}>{readinessRing}%</p>
                  <p className="text-[8px] text-white/20 font-mono uppercase tracking-widest">Implemented</p>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 flex-1">
                  {[
                    { label:"Frameworks",     value:stats.frameworks_tracked, color:"text-teal-400" },
                    { label:"Total Controls", value:stats.total_controls,    color:"text-white/30" },
                    { label:"Implemented",    value:stats.implemented,       color:"text-emerald-400" },
                    { label:"Failed Controls",value:stats.failed_controls,   color:stats.failed_controls>0?"text-red-400":"text-emerald-400" },
                    { label:"Evidence Items", value:stats.evidence_items,    color:"text-sky-400/60" },
                    { label:"Open Findings",  value:stats.open_findings,     color:stats.open_findings>0?"text-orange-400":"text-emerald-400" },
                    { label:"Crit. Findings", value:stats.critical_findings, color:stats.critical_findings>0?"text-red-400":"text-emerald-400" },
                    { label:"Attestations",   value:stats.attestations,      color:"text-white/20" },
                    { label:"Signed Att.",    value:stats.signed_attestations,color:"text-emerald-400/50" },
                    { label:"Avg Score",      value:stats.avg_control_score, color:scoreColor(stats.avg_control_score) },
                  ].slice(0,9).map(s=>(
                    <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                      <div className={`text-sm font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                      <div className="text-[8px] text-white/15 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t=>(
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-teal-400 text-teal-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t}</button>
              ))}
            </div>

            {/* Scorecard */}
            {tab==="scorecard" && (
              <div className="space-y-3">
                <p className="text-sm text-white/40 mb-3">CMGE · Readiness Scorecard — {scorecard.length} frameworks</p>
                {scorecard.map(s=>(
                  <div key={s.framework} className="border border-white/8 rounded-xl p-4">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="flex-1">
                        <p className="text-xs font-bold text-white/60">{s.framework_meta?.name ?? s.framework}</p>
                        <p className="text-[9px] font-mono text-white/20">{s.framework_meta?.domain} · {s.total} controls</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-2xl font-bold font-mono ${readinessRing>=80?"text-emerald-400":s.readiness_pct>=60?"text-amber-400":"text-red-400"}`} style={{color:s.readiness_pct>=80?"#34d399":s.readiness_pct>=60?"#fbbf24":"#f87171"}}>{s.readiness_pct}%</div>
                        <div className="text-[8px] font-mono text-white/15">ready</div>
                      </div>
                    </div>
                    <div className="bg-white/5 rounded-full h-1.5 mb-2">
                      <div className="h-1.5 rounded-full" style={{width:`${s.readiness_pct}%`,backgroundColor:s.readiness_pct>=80?"#34d399":s.readiness_pct>=60?"#fbbf24":"#f87171",transition:"width .6s ease"}} />
                    </div>
                    <div className="flex gap-4 text-[9px] font-mono">
                      <span className="text-emerald-400/50">{s.done} implemented</span>
                      <span className="text-red-400/40">{s.failed} failed</span>
                      <span className="text-sky-400/40">{s.has_evidence} w/ evidence</span>
                      {s.avg_score !== null && <span className={scoreColor(s.avg_score)}>avg {s.avg_score}</span>}
                    </div>
                  </div>
                ))}
                {scorecard.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No scorecard data yet.</div>}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 mt-4">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-CMG Invention Manifest · GP-NP-182</p>
                  <div className="grid sm:grid-cols-2 gap-1.5">
                    {[["CMGA","GP-#2755","Multi-Framework Control Registry — 8 frameworks, 16 seeded controls"],["CMGB","GP-#2756","Evidence Collector — CRTA-sealed, 7 types, per-control count"],["CMGC","GP-#2757","Gap Analysis / Finding Tracker — severity-tiered, CRTA-sealed"],["CMGD","GP-#2758","Attestation Workflow — auto-score from tested controls, CRTA-seal"],["CMGE","GP-#2759","Readiness Scorecard — per-framework % implemented, evidence count"],["CMGF","GP-#2760","CMG Stats Engine — total controls, evidence items, open findings"],["CMGG","GP-#2761","CMG Evidence Bundle — CRTA-sealed FedRAMP/SOC2/ISO27001 pack"],["CMGH","GP-#2762","Control Owner Registry — assigned owners with accountability chain"],["CMGI","GP-#2763","Control Test Scheduler — recurring test cadence with CRTA receipts"],["CMGJ","GP-#2764","Audit Report Generator — CRTA-sealed per-framework audit PDF brief"]].map(([id,gp,desc])=>(
                      <div key={id} className="flex gap-2 text-xs"><span className="font-mono text-teal-400/60 w-10 shrink-0">{id}</span><span className="text-white/20 font-mono w-16 shrink-0">{gp}</span><span className="text-white/40">{desc}</span></div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Controls */}
            {tab==="controls" && (
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <p className="text-sm text-white/40">CMGA · Control Registry — {controls.length} controls</p>
                  <select value={fwFilter} onChange={e=>setFwFilter(e.target.value)}
                    className="ml-auto bg-white/5 border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none">
                    <option value="">All frameworks</option>
                    {frameworks.map(f=><option key={f.id} value={f.id}>{f.id}</option>)}
                  </select>
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Collect Evidence (CMGB) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={evForm.control_id} onChange={e=>setEvForm(p=>({...p,control_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select control…</option>
                      {controls.map(c=><option key={c.control_id} value={c.control_id}>{c.ref} — {c.title}</option>)}
                    </select>
                    <select value={evForm.type} onChange={e=>setEvForm(p=>({...p,type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {EV_TYPES.map(t=><option key={t} value={t}>{t.replace(/_/g," ")}</option>)}
                    </select>
                    <input type="text" value={evForm.title} onChange={e=>setEvForm(p=>({...p,title:e.target.value}))}
                      placeholder="Evidence title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-teal-400" />
                    <input type="text" value={evForm.collected_by} onChange={e=>setEvForm(p=>({...p,collected_by:e.target.value}))}
                      placeholder="Collected by (analyst name)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addEvidence} disabled={!evForm.control_id||!evForm.title}
                    className="py-2 px-5 bg-teal-500/10 border border-teal-500/25 text-teal-400 text-xs font-mono rounded-lg hover:bg-teal-500/15 transition-all disabled:opacity-50">
                    Collect Evidence (CMGB) — CRTA-Sealed
                  </button>
                </div>
                <div className="space-y-2">
                  {controls.map(c=>(
                    <div key={c.control_id} className={`border rounded-xl p-4 ${c.status==="failed"?"border-red-500/20":c.status==="tested"?"border-emerald-500/10":"border-white/8"}`}>
                      <div className="flex items-start gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1.5 py-0.5 rounded">{c.framework}</span>
                            <span className="text-[9px] font-mono text-teal-400/50">{c.ref}</span>
                            <span className={`text-[9px] font-mono ${STATUS_COLOR[c.status]}`}>{c.status.replace(/_/g," ")}</span>
                            <span className="text-[9px] font-mono text-white/10 ml-auto">{c.evidence_count} evidence</span>
                            {c.score !== null && <span className={`text-[9px] font-bold font-mono ${scoreColor(c.score)}`}>{c.score}</span>}
                          </div>
                          <p className="text-xs font-semibold text-white/60">{c.title}</p>
                          {c.family && <p className="text-[9px] text-white/15">{c.family}</p>}
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          {["implemented","tested","failed"].filter(s=>s!==c.status).map(s=>(
                            <button key={s} onClick={()=>updateControl(c.control_id,s,s==="tested"?Math.floor(70+Math.random()*25):undefined)}
                              className={`text-[7px] font-mono border px-1.5 py-0.5 rounded transition-all ${STATUS_COLOR[s]?.replace("text-","border-").replace("/40","").replace("/60","")??""} hover:bg-white/5`}>
                              →{s}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Findings */}
            {tab==="findings" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CMGC · Gap Findings — {findings.length} findings ({findings.filter(f=>f.status==="open").length} open)</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Finding (CMGC) — CRTA-Sealed</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={findForm.control_id} onChange={e=>setFindForm(p=>({...p,control_id:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Link to control (optional)</option>
                      {controls.map(c=><option key={c.control_id} value={c.control_id}>{c.ref} — {c.title}</option>)}
                    </select>
                    <select value={findForm.severity} onChange={e=>setFindForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {FIND_SEVS.map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={findForm.title} onChange={e=>setFindForm(p=>({...p,title:e.target.value}))}
                      placeholder="Finding title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-teal-400" />
                    <input type="text" value={findForm.gap} onChange={e=>setFindForm(p=>({...p,gap:e.target.value}))}
                      placeholder="Gap description" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={findForm.remediation} onChange={e=>setFindForm(p=>({...p,remediation:e.target.value}))}
                      placeholder="Recommended remediation" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addFinding} disabled={!findForm.title}
                    className="py-2 px-5 bg-teal-500/10 border border-teal-500/25 text-teal-400 text-xs font-mono rounded-lg hover:bg-teal-500/15 transition-all disabled:opacity-50">
                    Log Finding (CMGC) — CRTA-Sealed
                  </button>
                  {findResult && <p className="text-xs text-emerald-400 font-mono">{findResult}</p>}
                </div>
                <div className="space-y-2">
                  {findings.map(f=>(
                    <div key={f.finding_id} className={`border rounded-xl p-4 flex items-start gap-3 ${f.status==="open"?SEV_STYLE[f.severity]?.split(" ")[1]??"":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[f.severity]}`}>{f.severity}</span>
                          <span className={`text-[9px] font-mono ${FIND_STATUS[f.status]}`}>{f.status.replace(/_/g," ")}</span>
                          {f.framework && <span className="text-[9px] font-mono text-white/15">{f.framework} {f.ref}</span>}
                          {f.due_date && <span className="text-[9px] font-mono text-white/10 ml-auto">Due: {fmtDate(f.due_date)}</span>}
                        </div>
                        <p className="text-xs font-semibold text-white/60">{f.title}</p>
                        {f.gap && <p className="text-[9px] text-white/20 mt-0.5">Gap: {f.gap}</p>}
                      </div>
                      {f.status==="open" && (
                        <button onClick={()=>remediateFinding(f.finding_id)}
                          className="shrink-0 text-[7px] font-mono border border-emerald-500/15 text-emerald-400/40 px-1.5 py-0.5 rounded hover:bg-emerald-500/8 transition-all">Remediate</button>
                      )}
                    </div>
                  ))}
                  {findings.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No gap findings. Log one above.</div>}
                </div>
              </div>
            )}

            {/* Attestations */}
            {tab==="attestations" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CMGD · Attestation Workflow — {attestations.length} attestations</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Attest Compliance (CMGD) — CRTA-Sealed, Auto-Scored</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={attForm.framework} onChange={e=>setAttForm(p=>({...p,framework:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {frameworks.map(f=><option key={f.id} value={f.id}>{f.id} — {f.name}</option>)}
                    </select>
                    <input type="text" value={attForm.attested_by} onChange={e=>setAttForm(p=>({...p,attested_by:e.target.value}))}
                      placeholder="Attested by (CISO, Compliance Lead…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-teal-400" />
                    <input type="text" value={attForm.scope} onChange={e=>setAttForm(p=>({...p,scope:e.target.value}))}
                      placeholder="Scope (production environment, all systems…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={attForm.period} onChange={e=>setAttForm(p=>({...p,period:e.target.value}))}
                      placeholder="Period (e.g. 2026-Q3)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={attest} disabled={!attForm.attested_by}
                    className="py-2 px-5 bg-teal-500/10 border border-teal-500/25 text-teal-400 text-xs font-mono rounded-lg hover:bg-teal-500/15 transition-all disabled:opacity-50">
                    Attest (CMGD) — CRTA-Sealed, Score Auto-Computed from Tested Controls
                  </button>
                </div>
                <div className="space-y-2">
                  {attestations.map(a=>(
                    <div key={a.att_id} className={`border rounded-xl p-4 flex items-start gap-3 ${a.status==="signed"?"border-emerald-500/15":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[9px] font-mono text-teal-400/50">{a.framework}</span>
                          <span className={`text-[9px] font-mono ${ATT_STATUS[a.status]}`}>{a.status}</span>
                          {a.period && <span className="text-[9px] font-mono text-white/15">{a.period}</span>}
                          <span className="text-[9px] font-mono text-white/10 ml-auto">{fmt(a.created_at)}</span>
                        </div>
                        <p className="text-xs font-semibold text-white/60">Attested by: {a.attested_by}</p>
                        {a.scope && <p className="text-[9px] text-white/20">{a.scope}</p>}
                        {a.score !== null && <p className={`text-[9px] font-bold font-mono mt-0.5 ${scoreColor(a.score)}`}>Control Score: {a.score}/100</p>}
                      </div>
                      {a.status==="draft" && (
                        <button onClick={()=>signAtt(a.att_id)}
                          className="shrink-0 text-[8px] font-mono border border-emerald-500/20 text-emerald-400/50 px-2 py-1 rounded hover:bg-emerald-500/10 transition-all">Sign</button>
                      )}
                    </div>
                  ))}
                  {attestations.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No attestations. Create one above.</div>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
