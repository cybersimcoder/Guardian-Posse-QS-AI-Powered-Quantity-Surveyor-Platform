/**
 * FAM-IRM — Incident Response Management Dashboard
 * GP-#2525–#2534 · GP-NP-159
 *
 * Full IR lifecycle: triage, NIST SP 800-61r2 playbooks, containment, eradication,
 * recovery tracking, lessons learned, MTTD/MTTR SLA, team assignments, exec brief.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Incident {
  incident_id: string; title: string; category: string; severity: string;
  status: string; description: string | null; affected_systems: string[];
  playbook_type: string; lead_responder: string | null;
  mttc_min: number | null; mttr_min: number | null;
  lesson_learned: string | null; created_at: string;
}
interface Stats { total: number; open: number; critical: number; avg_mttc_min: number; }
interface Brief {
  total_incidents: number; open_incidents: number; critical_incidents: number;
  avg_mttc_min: number; avg_mttr_min: number;
  active_incidents: Incident[]; recent_lessons: { incident_id: string; title: string; lesson_learned: string }[];
  receipt_crta: string; generated_at: string;
}
interface Playbook { type: string; name: string; step_count: number; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
function fmtMin(m: number | null) {
  if (!m || m === 0) return "—";
  if (m < 60) return `${Math.round(m)}m`;
  return `${Math.round(m/60)}h ${Math.round(m%60)}m`;
}

const SEV_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30 bg-red-500/5",
  high:     "text-orange-400 border-orange-500/30 bg-orange-500/5",
  medium:   "text-amber-400 border-amber-500/30 bg-amber-500/5",
  low:      "text-emerald-400 border-emerald-500/20",
};

const STATUS_FLOW = ["triage","contained","eradicated","recovered","post_review","closed"] as const;
const STATUS_STYLE: Record<string, string> = {
  triage:      "text-red-400 border-red-500/30",
  contained:   "text-orange-400 border-orange-500/30",
  eradicated:  "text-amber-400 border-amber-500/30",
  recovered:   "text-sky-400 border-sky-500/30",
  post_review: "text-purple-400 border-purple-500/30",
  closed:      "text-white/30 border-white/10",
};

export default function IncidentResponseManagement() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [sla, setSla] = useState<{ avg_mttc_min: number; avg_mttr_min: number; sla_targets: Record<string,{mttc_sla_min:number;mttr_sla_min:number}> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"incidents"|"playbooks"|"sla"|"brief"|"create">("incidents");

  // Active incident detail
  const [activeInc, setActiveInc] = useState<string | null>(null);
  const [activePlaybook, setActivePlaybook] = useState<{ name: string; steps: string[] } | null>(null);

  // Create form
  const [createForm, setCreateForm] = useState({
    title: "", category: "malware", severity: "medium", description: "",
    affected_systems: "", lead_responder: "",
  });
  const [creating, setCreating] = useState(false);
  const [createResult, setCreateResult] = useState<string | null>(null);

  // Lessons form
  const [lessonIncId, setLessonIncId] = useState("");
  const [lessonText, setLessonText] = useState("");

  // Team assignment
  const [assignIncId, setAssignIncId] = useState("");
  const [assignRole, setAssignRole] = useState("lead");
  const [assignee, setAssignee] = useState("");

  const load = useCallback(async () => {
    try {
      const [sd, id_, pb, bd, sl] = await Promise.all([
        fetch(`${BASE}/irm/stats`).then(r => r.json()),
        fetch(`${BASE}/irm/incidents?limit=20`).then(r => r.json()),
        fetch(`${BASE}/irm/playbooks`).then(r => r.json()),
        fetch(`${BASE}/irm/brief`).then(r => r.json()),
        fetch(`${BASE}/irm/sla`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setIncidents((id_.incidents ?? []) as Incident[]);
      setPlaybooks((pb.playbooks ?? []) as Playbook[]);
      setBrief(bd as Brief);
      setSla(sl as typeof sla);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function loadPlaybook(type: string) {
    const r = await fetch(`${BASE}/irm/playbooks/${type}`).then(d => d.json()) as { name?: string; steps?: string[] };
    setActivePlaybook({ name: r.name ?? type, steps: r.steps ?? [] });
  }

  async function createIncident() {
    setCreating(true); setCreateResult(null);
    try {
      const r = await fetch(`${BASE}/irm/incidents`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...createForm,
          affected_systems: createForm.affected_systems ? createForm.affected_systems.split(",").map(s => s.trim()) : [],
        }),
      }).then(d => d.json()) as { incident_id?: string; severity?: string };
      setCreateResult(`Created: ${r.incident_id} · ${r.severity}`);
      setCreateForm({ title: "", category: "malware", severity: "medium", description: "", affected_systems: "", lead_responder: "" });
      setTab("incidents");
      await load();
    } finally { setCreating(false); }
  }

  async function advancePhase(id: string, next: string) {
    const endpointMap: Record<string, string> = {
      contained: "contain", eradicated: "eradicate", recovered: "recover",
    };
    const ep = endpointMap[next];
    if (!ep) return;
    await fetch(`${BASE}/irm/incidents/${id}/${ep}`, { method: "POST" });
    await load();
  }

  async function submitLessons() {
    if (!lessonIncId || !lessonText) return;
    await fetch(`${BASE}/irm/incidents/${lessonIncId}/lessons`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lesson_learned: lessonText }),
    });
    setLessonIncId(""); setLessonText("");
    await load();
  }

  async function assign() {
    if (!assignIncId || !assignee) return;
    await fetch(`${BASE}/irm/incidents/${assignIncId}/assign`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: assignRole, assignee }),
    });
    setAssignIncId(""); setAssignee("");
  }

  const TABS = ["incidents","playbooks","sla","brief","create"] as const;
  const CATEGORIES = ["malware","ransomware","phishing","data_breach","ddos","insider","unauthorized_access","supply_chain","ics_ot","cloud","credential","web_app","other"] as const;

  return (
    <>
      <SiteMeta title="Incident Response · GP" description="FAM-IRM — IR lifecycle, 12 NIST playbooks, containment/eradication/recovery, MTTD/MTTR, exec brief." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-IRM · GP-#2525–#2534 · GP-NP-159</p>
          <h1 className="text-2xl font-bold">Incident Response Management</h1>
          <p className="text-white/40 text-sm mt-1">12 NIST SP 800-61r2 playbooks · Containment → Eradication → Recovery · MTTD/MTTR · CMMC IR.2.092/IR.2.093</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-indigo-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading IR posture…</p>
          </div>
        ) : (
          <>
            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
                {[
                  { label: "Total Incidents", value: stats.total,         color: "text-white/50" },
                  { label: "Open",            value: stats.open,          color: stats.open > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Critical",        value: stats.critical,      color: stats.critical > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Avg MTTC",        value: fmtMin(stats.avg_mttc_min), color: "text-sky-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-4 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/25 uppercase tracking-wider font-mono">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-indigo-400 text-indigo-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Incidents */}
            {tab === "incidents" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IRMA · Active + Recent Incidents</p>
                {incidents.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">No incidents — use Create tab to declare one.</div>
                ) : (
                  <div className="space-y-3">
                    {incidents.map(inc => (
                      <div key={inc.incident_id} className={`border rounded-xl overflow-hidden ${
                        inc.severity === "critical" ? "border-red-500/25" :
                        inc.severity === "high" ? "border-orange-500/20" : "border-white/8"
                      }`}>
                        <div className="p-4 cursor-pointer" onClick={() => setActiveInc(activeInc === inc.incident_id ? null : inc.incident_id)}>
                          <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[inc.severity] ?? "text-white/30 border-white/8"}`}>{inc.severity.toUpperCase()}</span>
                                <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${STATUS_STYLE[inc.status] ?? "text-white/30 border-white/8"}`}>{inc.status}</span>
                                <span className="text-[9px] text-white/20 font-mono border border-white/8 px-1.5 py-0.5 rounded">{inc.category}</span>
                              </div>
                              <p className="text-sm text-white/70 font-semibold">{inc.title}</p>
                              <p className="text-[10px] text-white/25 font-mono">{inc.incident_id} · {fmt(inc.created_at)}</p>
                            </div>
                            <div className="text-right shrink-0 text-[10px] font-mono text-white/25">
                              {inc.mttc_min && <p>MTTC: {fmtMin(inc.mttc_min)}</p>}
                              {inc.mttr_min && <p>MTTR: {fmtMin(inc.mttr_min)}</p>}
                            </div>
                          </div>
                          {/* Phase progress */}
                          <div className="flex gap-0.5">
                            {STATUS_FLOW.map(s => (
                              <div key={s} className={`h-1 flex-1 rounded-full ${
                                STATUS_FLOW.indexOf(inc.status as typeof STATUS_FLOW[number]) >= STATUS_FLOW.indexOf(s) ? "bg-indigo-500/60" : "bg-white/8"
                              }`} />
                            ))}
                          </div>
                        </div>
                        {activeInc === inc.incident_id && (
                          <div className="border-t border-white/8 p-4 space-y-3">
                            {inc.description && <p className="text-xs text-white/40">{inc.description}</p>}
                            {inc.affected_systems?.length > 0 && (
                              <p className="text-[10px] text-white/25 font-mono">Systems: {inc.affected_systems.join(", ")}</p>
                            )}
                            <div className="flex flex-wrap gap-2">
                              {["contained","eradicated","recovered"].map(next => {
                                const idx = STATUS_FLOW.indexOf(next as typeof STATUS_FLOW[number]);
                                const curIdx = STATUS_FLOW.indexOf(inc.status as typeof STATUS_FLOW[number]);
                                if (curIdx !== idx - 1) return null;
                                return (
                                  <button key={next} onClick={() => advancePhase(inc.incident_id, next)}
                                    className="text-xs font-mono border border-indigo-500/30 text-indigo-400 px-3 py-1.5 rounded-lg hover:bg-indigo-500/10 transition-all capitalize">
                                    Mark {next} (IRM{next === "contained" ? "C" : next === "eradicated" ? "D" : "E"})
                                  </button>
                                );
                              })}
                              <button onClick={() => { setLessonIncId(inc.incident_id); setTab("brief"); }}
                                className="text-[10px] font-mono border border-white/10 text-white/25 px-2 py-1 rounded hover:text-white/40 transition-all">
                                Lessons Learned
                              </button>
                              <button onClick={async () => { await loadPlaybook(inc.playbook_type); setTab("playbooks"); }}
                                className="text-[10px] font-mono border border-white/10 text-white/25 px-2 py-1 rounded hover:text-white/40 transition-all">
                                Playbook
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Playbooks */}
            {tab === "playbooks" && (
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1 space-y-1">
                  <p className="text-sm text-white/40 mb-3">IRMB · 12 NIST SP 800-61r2 Playbooks</p>
                  {playbooks.map(pb => (
                    <button key={pb.type} onClick={() => loadPlaybook(pb.type)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-all ${
                        activePlaybook?.name === pb.name
                          ? "bg-indigo-500/15 border border-indigo-500/30 text-indigo-400"
                          : "border border-white/8 text-white/40 hover:text-white/60 hover:border-white/15"
                      }`}>
                      <p className="font-mono truncate">{pb.type}</p>
                      <p className="text-[9px] text-white/20">{pb.step_count} steps</p>
                    </button>
                  ))}
                </div>
                <div className="sm:col-span-2">
                  {activePlaybook ? (
                    <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                      <p className="text-sm font-semibold text-white/70 mb-4">{activePlaybook.name}</p>
                      <ol className="space-y-2">
                        {activePlaybook.steps.map((step, i) => (
                          <li key={`step-${i}`} className="flex gap-3">
                            <span className="text-[10px] font-mono text-indigo-400/50 w-5 shrink-0 mt-0.5">{i + 1}.</span>
                            <span className="text-xs text-white/50 leading-relaxed">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-32 border border-white/8 rounded-xl text-white/20 text-sm">
                      Select a playbook to view steps
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SLA */}
            {tab === "sla" && sla && (
              <div className="space-y-4">
                <p className="text-sm text-white/40">IRMG · MTTD/MTTR SLA Tracker</p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-3 uppercase tracking-widest">Org Averages</p>
                    <div className="space-y-3">
                      {[
                        { label: "Avg Mean Time to Contain (MTTC)", value: fmtMin(sla.avg_mttc_min) },
                        { label: "Avg Mean Time to Recover (MTTR)", value: fmtMin(sla.avg_mttr_min) },
                      ].map(m => (
                        <div key={m.label}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-white/40">{m.label}</span>
                            <span className="font-mono text-white/60">{m.value}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-3 uppercase tracking-widest">SLA Targets (NIST SP 800-61r2)</p>
                    {Object.entries(sla.sla_targets ?? {}).map(([sev, targets]) => (
                      <div key={sev} className="mb-2">
                        <p className={`text-[10px] font-mono capitalize mb-0.5 ${
                          sev === "critical" ? "text-red-400" : sev === "high" ? "text-orange-400" :
                          sev === "medium" ? "text-amber-400" : "text-emerald-400"
                        }`}>{sev}</p>
                        <div className="flex gap-4 text-[9px] text-white/25 font-mono">
                          <span>Contain ≤ {fmtMin(targets.mttc_sla_min)}</span>
                          <span>Recover ≤ {fmtMin(targets.mttr_sla_min)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Brief */}
            {tab === "brief" && brief && (
              <div className="space-y-4">
                <p className="text-sm text-white/40">IRMI · Exec IR Brief — {fmt(brief.generated_at)}</p>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-2">IR Posture</p>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between"><span className="text-white/40">Total</span><span className="font-mono text-white/50">{brief.total_incidents}</span></div>
                      <div className="flex justify-between"><span className="text-orange-400/60">Open</span><span className="font-mono text-white/50">{brief.open_incidents}</span></div>
                      <div className="flex justify-between"><span className="text-red-400/60">Critical</span><span className="font-mono text-white/50">{brief.critical_incidents}</span></div>
                      <div className="flex justify-between"><span className="text-sky-400/60">Avg MTTC</span><span className="font-mono text-white/50">{fmtMin(brief.avg_mttc_min)}</span></div>
                    </div>
                    <p className="text-[9px] font-mono text-white/15 mt-3 break-all">{brief.receipt_crta?.slice(0,28)}…</p>
                  </div>
                  <div className="sm:col-span-2 border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-3">Recent Lessons Learned (IRMF)</p>
                    {brief.recent_lessons?.length ? (
                      <div className="space-y-3">
                        {brief.recent_lessons.map(l => (
                          <div key={l.incident_id} className="border-l border-indigo-500/30 pl-3">
                            <p className="text-xs text-white/50 font-semibold mb-0.5">{l.title}</p>
                            <p className="text-xs text-white/35">{l.lesson_learned}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-white/25">No lessons learned captured yet.</p>
                    )}
                  </div>
                </div>

                {/* Lessons form */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">IRMF · Capture Lessons Learned</p>
                  <input type="text" value={lessonIncId} onChange={e => setLessonIncId(e.target.value)}
                    placeholder="Incident ID" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                  <textarea value={lessonText} onChange={e => setLessonText(e.target.value)} rows={3}
                    placeholder="Lessons learned and recommendations to prevent recurrence…"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  <button onClick={submitLessons} disabled={!lessonIncId || !lessonText}
                    className="py-2 px-4 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                    Submit Lessons (IRMF)
                  </button>
                </div>

                {/* Team assignment */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">IRMH · Team Assignment</p>
                  <div className="grid grid-cols-3 gap-2">
                    <input type="text" value={assignIncId} onChange={e => setAssignIncId(e.target.value)}
                      placeholder="Incident ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={assignRole} onChange={e => setAssignRole(e.target.value)}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["lead","analyst","forensics","comms","legal","exec"].map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <input type="text" value={assignee} onChange={e => setAssignee(e.target.value)}
                      placeholder="Assignee" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={assign} disabled={!assignIncId || !assignee}
                    className="py-2 px-4 bg-white/5 border border-white/10 text-white/40 text-xs font-mono rounded-lg hover:bg-white/8 transition-all disabled:opacity-50">
                    Assign Role
                  </button>
                </div>
              </div>
            )}

            {/* Create */}
            {tab === "create" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">IRMA · Declare Incident</p>
                  <input type="text" value={createForm.title} onChange={e => setCreateForm(p => ({ ...p, title: e.target.value }))}
                    placeholder="Incident title" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={createForm.category} onChange={e => setCreateForm(p => ({ ...p, category: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CATEGORIES.map(c => <option key={c} value={c}>{c.replace("_"," ")}</option>)}
                    </select>
                    <select value={createForm.severity} onChange={e => setCreateForm(p => ({ ...p, severity: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <textarea value={createForm.description} onChange={e => setCreateForm(p => ({ ...p, description: e.target.value }))}
                    placeholder="Incident description…" rows={3}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  <input type="text" value={createForm.affected_systems} onChange={e => setCreateForm(p => ({ ...p, affected_systems: e.target.value }))}
                    placeholder="Affected systems (comma-separated)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <input type="text" value={createForm.lead_responder} onChange={e => setCreateForm(p => ({ ...p, lead_responder: e.target.value }))}
                    placeholder="Lead responder (optional)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <button onClick={createIncident} disabled={creating || !createForm.title}
                    className="w-full py-2 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                    {creating ? "Declaring…" : "Declare Incident (IRMA)"}
                  </button>
                  {createResult && <p className="text-xs text-emerald-400 font-mono">{createResult}</p>}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">IR Lifecycle Phases</p>
                  {[
                    { phase: "Triage",       desc: "Classify incident, assess scope, declare severity", color: "text-red-400" },
                    { phase: "Containment",  desc: "Stop spread; isolate affected systems (IRMC)", color: "text-orange-400" },
                    { phase: "Eradication",  desc: "Remove threat; close all IOCs (IRMD)", color: "text-amber-400" },
                    { phase: "Recovery",     desc: "Restore services; verify clean (IRME)", color: "text-sky-400" },
                    { phase: "Post-Review",  desc: "Lessons learned + remediation plan (IRMF)", color: "text-purple-400" },
                  ].map(p => (
                    <div key={p.phase} className="mb-3">
                      <p className={`text-xs font-semibold mb-0.5 ${p.color}`}>{p.phase}</p>
                      <p className="text-[10px] text-white/35">{p.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-IRM Invention Manifest · GP-NP-159</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["IRMA","GP-#2525","Incident Triage & Classification — severity/category/impact scoring"],
                  ["IRMB","GP-#2526","NIST SP 800-61r2 Playbook Engine — 12 typed playbooks with step lists"],
                  ["IRMC","GP-#2527","Containment Workflow — phase-gated containment action tracking"],
                  ["IRMD","GP-#2528","Eradication Checklist — IOC-linked eradication step engine"],
                  ["IRME","GP-#2529","Recovery Tracker — service restoration gating with MTTR calc"],
                  ["IRMF","GP-#2530","Lessons-Learned Capture — post-incident review record"],
                  ["IRMG","GP-#2531","MTTD/MTTR SLA Tracker — mean time metrics vs NIST targets"],
                  ["IRMH","GP-#2532","IR Team Assignment Manager — role-based responder assignment"],
                  ["IRMI","GP-#2533","Exec IR Briefing Generator — CRTA-sealed board-ready IR brief"],
                  ["IRMJ","GP-#2534","Incident Evidence Bundle — CRTA-sealed full IR evidence pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-indigo-400/60 w-10 shrink-0">{id}</span>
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
