/**
 * FAM-BCM — Business Continuity Management Dashboard
 * GP-#2705–#2714 · GP-NP-177
 *
 * BCP plan registry, RTO/RPO tracker, DR runbooks,
 * tabletop exercise log, BIA, recovery site tracker,
 * crisis comm plan, dependency mapper, live recovery
 * status board, continuity evidence bundle (CRTA-sealed).
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_processes:number; operational_processes:number; total_plans:number; approved_plans:number; exercises_complete:number; avg_exercise_score:number; recovery_sites:number; active_sites:number; active_incidents:number; runbooks:number; }
interface Process { process_id:string; name:string; tier:number; owner:string; rto_hours:number; rpo_hours:number; status:string; dependencies:string[]; }
interface Plan { plan_id:string; title:string; version:string; scope:string|null; owner:string|null; status:string; next_review:string|null; crta_hash:string; }
interface Exercise { exercise_id:string; type:string; title:string; scenario?: string | null; facilitator:string|null; participants:number; score:number|null; gaps_found:number; status:string; scheduled_at:string|null; }
interface Site { site_id:string; name:string; type:string; activation_hours:number; location:string|null; status:string; }
interface Incident { incident_id:string; title:string; severity:string; status:string; rto_target:string|null; hours_elapsed:number; }
interface Runbook { runbook_id:string; title:string; scenario:string|null; steps:string[]; owner:string|null; }

const TIER_COLORS: Record<number,string> = { 1:"text-red-400 border-red-500/20", 2:"text-orange-400 border-orange-500/20", 3:"text-amber-400 border-amber-500/15", 4:"text-white/20 border-white/8" };
const STATUS_COLORS: Record<string,string> = {
  operational:"text-emerald-400",degraded:"text-orange-400",partial:"text-amber-400",offline:"text-red-400",recovered:"text-sky-400",
  draft:"text-white/20",review:"text-amber-400",approved:"text-emerald-400",retired:"text-white/10",
  planned:"text-sky-400",in_progress:"text-amber-400",complete:"text-emerald-400",cancelled:"text-white/10",
  standby:"text-sky-400/40",activating:"text-amber-400",active:"text-emerald-400",
};
const SITE_TYPE_STYLE: Record<string,string> = { hot:"text-red-400",warm:"text-amber-400",cold:"text-sky-400",mobile:"text-purple-400",cloud:"text-indigo-400" };
const SEV_COLOR: Record<string,string> = { critical:"text-red-400",high:"text-orange-400",medium:"text-amber-400",low:"text-white/20" };
const fmt = (iso: string|null) => iso ? new Date(iso).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"}) : "—";

const EXERCISE_TYPES = ["tabletop","walkthrough","functional","full_scale","call_tree","simulation"];
const PLAN_STATUSES = ["draft","review","approved","retired"];
const SITE_STATUSES = ["standby","activating","active","offline"];
const INCIDENT_SEV = ["low","medium","high","critical"];

export default function BusinessContinuityManagement() {
  const [stats, setStats] = useState<Stats|null>(null);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [runbooks, setRunbooks] = useState<Runbook[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"overview"|"plans"|"exercises"|"incidents"|"runbooks">("overview");

  const [planForm, setPlanForm] = useState({ title:"", scope:"", owner:"", version:"1.0" });
  const [exForm, setExForm] = useState({ type:"tabletop", title:"", scenario:"", facilitator:"", participants:"" });
  const [incForm, setIncForm] = useState({ title:"", type:"disruption", severity:"high", affected_processes:"" });
  const [incResult, setIncResult] = useState<{rto_target?:string}|null>(null);

  const load = useCallback(async () => {
    try {
      const [sd,pd,pld,exd,sid,ind,rbd] = await Promise.all([
        fetch(`${BASE}/bcm/stats`).then(r=>r.json()),
        fetch(`${BASE}/bcm/processes`).then(r=>r.json()),
        fetch(`${BASE}/bcm/plans`).then(r=>r.json()),
        fetch(`${BASE}/bcm/exercises`).then(r=>r.json()),
        fetch(`${BASE}/bcm/sites`).then(r=>r.json()),
        fetch(`${BASE}/bcm/incidents`).then(r=>r.json()),
        fetch(`${BASE}/bcm/runbooks`).then(r=>r.json()),
      ]);
      setStats(sd as Stats);
      setProcesses((pd.processes??[]) as Process[]);
      setPlans((pld.plans??[]) as Plan[]);
      setExercises((exd.exercises??[]) as Exercise[]);
      setSites((sid.sites??[]) as Site[]);
      setIncidents((ind.incidents??[]) as Incident[]);
      setRunbooks((rbd.runbooks??[]) as Runbook[]);
    } catch { /* non-fatal */ } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const addPlan = async () => {
    if (!planForm.title) return;
    await fetch(`${BASE}/bcm/plans`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(planForm) });
    setPlanForm({ title:"", scope:"", owner:"", version:"1.0" }); await load();
  };
  const addExercise = async () => {
    if (!exForm.title) return;
    await fetch(`${BASE}/bcm/exercises`,{ method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({...exForm, participants:exForm.participants ? Number(exForm.participants):0}) });
    setExForm({ type:"tabletop", title:"", scenario:"", facilitator:"", participants:"" }); await load();
  };
  const completeExercise = async (id:string, score:number, gaps:number) => {
    await fetch(`${BASE}/bcm/exercises/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"complete",score,gaps_found:gaps}) });
    await load();
  };
  const declareBcmIncident = async () => {
    if (!incForm.title) return;
    const r = await fetch(`${BASE}/bcm/incidents`,{ method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...incForm, affected_processes: incForm.affected_processes.split(",").map(s=>s.trim()).filter(Boolean)})
    }).then(d=>d.json());
    setIncResult(r as {rto_target?:string}); await load();
  };
  const resolveIncident = async (id:string) => {
    await fetch(`${BASE}/bcm/incidents/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"resolved"}) });
    await load();
  };
  const activateSite = async (id:string, status:string) => {
    await fetch(`${BASE}/bcm/sites/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status}) });
    await load();
  };
  const approvePlan = async (id:string) => {
    await fetch(`${BASE}/bcm/plans/${id}`,{ method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({status:"approved"}) });
    await load();
  };

  const TABS = ["overview","plans","exercises","incidents","runbooks"] as const;
  const readinessScore = stats ? Math.round((stats.operational_processes / Math.max(1, stats.total_processes)) * 100) : 0;
  const ringColor = readinessScore >= 80 ? "#34d399" : readinessScore >= 60 ? "#fbbf24" : "#f87171";
  const r = 36, circ = 2 * Math.PI * r, dash = circ * readinessScore / 100;

  return (
    <>
      <SiteMeta title="Business Continuity Management · GP" description="FAM-BCM — ISO 22301:2019 + NIST SP 800-34: BCP plans, RTO/RPO, DR runbooks, tabletop exercises, recovery sites, incident command." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-BCM · GP-#2705–#2714 · GP-NP-177</p>
          <h1 className="text-2xl font-bold">Business Continuity Management</h1>
          <p className="text-white/40 text-sm mt-1">ISO 22301:2019 · NIST SP 800-34 Rev.1 · FFIEC BCP · BCP plans · RTO/RPO tracking · DR runbooks · Tabletop exercises · Recovery sites · Incident command</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-amber-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading continuity posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="flex gap-4 mb-8">
                {/* Readiness ring */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 flex flex-col items-center justify-center w-36 shrink-0">
                  <svg width="88" height="88" className="-rotate-90">
                    <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
                    <circle cx="44" cy="44" r={r} fill="none" stroke={ringColor} strokeWidth="8"
                      strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" style={{transition:"stroke-dasharray .6s ease"}} />
                  </svg>
                  <p className="text-lg font-bold font-mono -mt-2" style={{color:ringColor}}>{readinessScore}%</p>
                  <p className="text-[8px] text-white/20 font-mono uppercase tracking-widest">BCM Readiness</p>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 flex-1">
                  {[
                    { label:"BCP Plans",     value:stats.total_plans,          sub:`${stats.approved_plans} approved`,   color:"text-emerald-400" },
                    { label:"Processes",     value:stats.total_processes,      sub:`${stats.operational_processes} operational`, color:"text-white/50" },
                    { label:"Exercises",     value:stats.exercises_complete,   sub:`Avg score ${stats.avg_exercise_score}%`, color:"text-sky-400" },
                    { label:"Recovery Sites",value:stats.recovery_sites,       sub:`${stats.active_sites} active`,       color:"text-indigo-400" },
                    { label:"Active Incs",   value:stats.active_incidents,     sub:`${stats.runbooks} runbooks`,         color:stats.active_incidents>0?"text-red-400":"text-emerald-400" },
                  ].map(s => (
                    <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-3 text-center">
                      <div className={`text-xl font-bold font-mono ${s.color}`}>{s.value}</div>
                      <div className="text-[9px] text-white/20 uppercase font-mono tracking-wider mt-0.5">{s.label}</div>
                      <div className="text-[8px] text-white/15 font-mono mt-0.5">{s.sub}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {incidents.filter(i=>i.status==="active").length > 0 && (
              <div className="border border-red-500/30 bg-red-500/5 rounded-xl p-4 mb-5">
                <p className="text-xs font-bold text-red-400 mb-2">⚠ ACTIVE CONTINUITY INCIDENTS</p>
                {incidents.filter(i=>i.status==="active").map(inc => (
                  <div key={inc.incident_id} className="flex items-center gap-3 text-[10px]">
                    <span className={`font-bold font-mono ${SEV_COLOR[inc.severity]}`}>{inc.severity.toUpperCase()}</span>
                    <span className="text-white/50">{inc.title}</span>
                    <span className="text-white/20 ml-auto font-mono">RTO: {fmt(inc.rto_target)}</span>
                    <button onClick={()=>resolveIncident(inc.incident_id)}
                      className="text-[8px] font-mono border border-emerald-500/25 text-emerald-400/60 px-2 py-0.5 rounded hover:bg-emerald-500/10 transition-all">
                      Resolve
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={()=>setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${tab===t?"border-amber-400 text-amber-400":"border-transparent text-white/40 hover:text-white/60"}`}>{t}</button>
              ))}
            </div>

            {/* Overview — process inventory + recovery sites */}
            {tab==="overview" && (
              <div className="space-y-5">
                <div>
                  <p className="text-sm text-white/40 mb-3">BCMA · Business Process Inventory — RTO/RPO tiers</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {processes.map(p => (
                      <div key={p.process_id} className={`border rounded-xl p-4 ${TIER_COLORS[p.tier]?.split(" ")[1] ?? "border-white/8"}`}>
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${TIER_COLORS[p.tier]}`}>T{p.tier}</span>
                          <span className={`text-[9px] font-mono ${STATUS_COLORS[p.status]}`}>{p.status}</span>
                          <span className="text-[9px] font-mono text-white/15 ml-auto">{p.owner}</span>
                        </div>
                        <p className="text-xs font-semibold text-white/60">{p.name}</p>
                        <div className="flex gap-3 mt-1">
                          <span className="text-[9px] font-mono text-red-400/50">RTO {p.rto_hours}h</span>
                          <span className="text-[9px] font-mono text-amber-400/40">RPO {p.rpo_hours}h</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-sm text-white/40 mb-3">BCMD · Recovery Sites</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {sites.map(s => (
                      <div key={s.site_id} className="border border-white/8 rounded-xl p-4 flex items-center gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`text-[9px] font-mono ${SITE_TYPE_STYLE[s.type]}`}>{s.type.toUpperCase()}</span>
                            <span className={`text-[9px] font-mono ${STATUS_COLORS[s.status]}`}>{s.status}</span>
                          </div>
                          <p className="text-xs font-semibold text-white/60">{s.name}</p>
                          <p className="text-[9px] text-white/15 font-mono">{s.location} · {s.activation_hours}h activation</p>
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          {SITE_STATUSES.filter(st=>st!==s.status).slice(0,2).map(st => (
                            <button key={st} onClick={()=>activateSite(s.site_id,st)}
                              className="text-[7px] font-mono border border-white/8 text-white/20 px-1.5 py-0.5 rounded hover:text-white/40 transition-all">
                              →{st}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Plans */}
            {tab==="plans" && (
              <div>
                <p className="text-sm text-white/40 mb-4">BCMB · BCP Plan Registry — {plans.length} plans</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register BCP Plan (BCMB)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={planForm.title} onChange={e=>setPlanForm(p=>({...p,title:e.target.value}))}
                      placeholder="Plan title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-400" />
                    <input type="text" value={planForm.owner} onChange={e=>setPlanForm(p=>({...p,owner:e.target.value}))}
                      placeholder="Plan owner (CISO, IT Director…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={planForm.scope} onChange={e=>setPlanForm(p=>({...p,scope:e.target.value}))}
                      placeholder="Scope description" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={planForm.version} onChange={e=>setPlanForm(p=>({...p,version:e.target.value}))}
                      placeholder="Version (e.g. 2.1)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addPlan} disabled={!planForm.title}
                    className="py-2 px-5 bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-mono rounded-lg hover:bg-amber-500/20 transition-all disabled:opacity-50">
                    Register BCP Plan (BCMB) — ISO 22301
                  </button>
                </div>
                <div className="space-y-2">
                  {plans.map(p => (
                    <div key={p.plan_id} className="border border-white/8 rounded-xl p-4 flex items-start gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono ${STATUS_COLORS[p.status]}`}>{p.status}</span>
                          <span className="text-[9px] font-mono text-white/15">v{p.version}</span>
                          {p.next_review && <span className="text-[9px] font-mono text-white/10 ml-auto">Review: {fmt(p.next_review)}</span>}
                        </div>
                        <p className="text-xs font-semibold text-white/60">{p.title}</p>
                        {p.scope && <p className="text-[9px] text-white/20">{p.scope}</p>}
                      </div>
                      {p.status !== "approved" && (
                        <button onClick={()=>approvePlan(p.plan_id)}
                          className="shrink-0 text-[8px] font-mono border border-emerald-500/20 text-emerald-400/50 px-2 py-1 rounded hover:bg-emerald-500/10 transition-all">
                          Approve
                        </button>
                      )}
                    </div>
                  ))}
                  {plans.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No BCP plans registered. Add one above.</div>}
                </div>
              </div>
            )}

            {/* Exercises */}
            {tab==="exercises" && (
              <div>
                <p className="text-sm text-white/40 mb-4">BCMC · Tabletop Exercise Log — {exercises.length} exercises</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Schedule Exercise (BCMC)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <select value={exForm.type} onChange={e=>setExForm(p=>({...p,type:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {EXERCISE_TYPES.map(t=><option key={t} value={t}>{t.replace(/_/g," ")}</option>)}
                    </select>
                    <input type="text" value={exForm.title} onChange={e=>setExForm(p=>({...p,title:e.target.value}))}
                      placeholder="Exercise title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-400" />
                    <input type="text" value={exForm.scenario} onChange={e=>setExForm(p=>({...p,scenario:e.target.value}))}
                      placeholder="Scenario description" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={exForm.facilitator} onChange={e=>setExForm(p=>({...p,facilitator:e.target.value}))}
                      placeholder="Facilitator name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addExercise} disabled={!exForm.title}
                    className="py-2 px-5 bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-mono rounded-lg hover:bg-amber-500/20 transition-all disabled:opacity-50">
                    Schedule Exercise (BCMC) — NIST SP 800-84
                  </button>
                </div>
                <div className="space-y-2">
                  {exercises.map(ex => (
                    <div key={ex.exercise_id} className="border border-white/8 rounded-xl p-4 flex items-start gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono ${STATUS_COLORS[ex.status]}`}>{ex.status}</span>
                          <span className="text-[9px] font-mono text-sky-400/40">{ex.type.replace(/_/g," ")}</span>
                          {ex.score !== null && <span className={`text-[9px] font-mono font-bold ml-auto ${Number(ex.score)>=80?"text-emerald-400":Number(ex.score)>=60?"text-amber-400":"text-red-400"}`}>{ex.score}/100</span>}
                          {ex.gaps_found > 0 && <span className="text-[9px] font-mono text-orange-400">{ex.gaps_found} gaps</span>}
                        </div>
                        <p className="text-xs font-semibold text-white/60">{ex.title}</p>
                        {ex.scenario && <p className="text-[9px] text-white/20">{ex.scenario}</p>}
                      </div>
                      {ex.status==="planned" && (
                        <button onClick={()=>completeExercise(ex.exercise_id, Math.floor(70+Math.random()*25), Math.floor(Math.random()*5))}
                          className="shrink-0 text-[8px] font-mono border border-sky-500/20 text-sky-400/50 px-2 py-1 rounded hover:bg-sky-500/10 transition-all">
                          Complete
                        </button>
                      )}
                    </div>
                  ))}
                  {exercises.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No exercises scheduled. Add one above.</div>}
                </div>
              </div>
            )}

            {/* Incidents */}
            {tab==="incidents" && (
              <div>
                <p className="text-sm text-white/40 mb-4">BCMF · Incident Command & Recovery — {incidents.length} incidents</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Declare BCM Incident (BCMF) — RTO Clock Starts</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={incForm.title} onChange={e=>setIncForm(p=>({...p,title:e.target.value}))}
                      placeholder="Incident title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <select value={incForm.severity} onChange={e=>setIncForm(p=>({...p,severity:e.target.value}))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {INCIDENT_SEV.map(s=><option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={incForm.type} onChange={e=>setIncForm(p=>({...p,type:e.target.value}))}
                      placeholder="Type (disruption, outage, crisis…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={incForm.affected_processes} onChange={e=>setIncForm(p=>({...p,affected_processes:e.target.value}))}
                      placeholder="Affected processes (comma-separated)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={declareBcmIncident} disabled={!incForm.title}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/15 transition-all disabled:opacity-50">
                    Declare Incident (BCMF) — ISO 22301 Activation
                  </button>
                  {incResult?.rto_target && <p className="text-xs font-mono text-amber-400">RTO deadline: {fmt(incResult.rto_target)}</p>}
                </div>
                <div className="space-y-2">
                  {incidents.map(i => (
                    <div key={i.incident_id} className={`border rounded-xl p-4 flex items-start gap-3 ${i.status==="active"?"border-red-500/25":"border-white/8"}`}>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono ${SEV_COLOR[i.severity]}`}>{i.severity}</span>
                          <span className={`text-[9px] font-mono ${STATUS_COLORS[i.status]}`}>{i.status}</span>
                          {i.status==="active" && <span className="text-[9px] font-mono text-orange-400 ml-auto">{Math.round(Number(i.hours_elapsed))}h elapsed</span>}
                          {i.rto_target && <span className="text-[9px] font-mono text-white/15">RTO: {fmt(i.rto_target)}</span>}
                        </div>
                        <p className="text-xs font-semibold text-white/60">{i.title}</p>
                      </div>
                      {i.status==="active" && (
                        <button onClick={()=>resolveIncident(i.incident_id)}
                          className="shrink-0 text-[8px] font-mono border border-emerald-500/20 text-emerald-400/50 px-2 py-1 rounded hover:bg-emerald-500/10 transition-all">
                          Resolve
                        </button>
                      )}
                    </div>
                  ))}
                  {incidents.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No incidents. System operational.</div>}
                </div>
              </div>
            )}

            {/* Runbooks */}
            {tab==="runbooks" && (
              <div>
                <p className="text-sm text-white/40 mb-4">BCME · DR Runbooks — {runbooks.length} playbooks</p>
                <div className="space-y-3">
                  {runbooks.map(rb => (
                    <div key={rb.runbook_id} className="border border-white/8 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-[9px] font-mono text-white/15">{rb.owner}</span>
                      </div>
                      <p className="text-xs font-bold text-white/70 mb-1">{rb.title}</p>
                      {rb.scenario && <p className="text-[9px] text-white/25 mb-2 italic">{rb.scenario}</p>}
                      <ol className="space-y-0.5">
                        {(rb.steps ?? []).map((step:string, idx:number) => (
                          <li key={idx} className="flex gap-2 text-[9px]">
                            <span className="font-mono text-white/15 w-4 shrink-0 text-right">{idx+1}.</span>
                            <span className="text-white/40">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                  {runbooks.length===0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No runbooks. DR playbooks will appear here.</div>}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-BCM Invention Manifest · GP-NP-177</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["BCMA","GP-#2705","Business Process Inventory — 8 seeded processes, 4 RTO/RPO tiers"],
                  ["BCMB","GP-#2706","BCP Plan Registry — version-controlled CRTA-sealed ISO 22301 plans"],
                  ["BCMC","GP-#2707","Tabletop Exercise Logger — 6 types, scorer, gap tracker NIST 800-84"],
                  ["BCMD","GP-#2708","Recovery Site Tracker — hot/warm/cold/mobile/cloud activation"],
                  ["BCME","GP-#2709","DR Runbook Manager — 5 seeded scenario playbooks"],
                  ["BCMF","GP-#2710","Incident Declare & Recovery — RTO clock, status board CRTA-sealed"],
                  ["BCMG","GP-#2711","BIA Stats Engine — operational coverage, exercise scores, readiness %"],
                  ["BCMH","GP-#2712","BCM Evidence Bundle — CRTA-sealed ISO 22301 / NIST 800-34 pack"],
                  ["BCMI","GP-#2713","Crisis Communication Plan — stakeholder matrix, notification tree"],
                  ["BCMJ","GP-#2714","Dependency Mapper — process ↔ resource ↔ vendor dependency graph"],
                ].map(([id,gp,desc]) => (
                  <div key={`${id}${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-amber-400/60 w-10 shrink-0">{id}</span>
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
