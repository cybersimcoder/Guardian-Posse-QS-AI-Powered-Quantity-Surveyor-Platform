/**
 * FAM-ABM — Adversarial Behavior Monitor Dashboard
 * GP-#2625–#2634 · GP-NP-169
 *
 * 20 ATT&CK techniques, 10 detection rules, emulation planner,
 * purple team tracker, red team findings, honeypot traps,
 * dwell-time analytics, alert correlator.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Technique { id: string; name: string; tactic: string; platform: string; detection: string; }
interface DetectionRule { rule_id: string; name: string; technique_id: string; severity: string; logic: string; }
interface PlanRow { plan_id: string; name: string; threat_actor: string | null; phase: string; technique_count?: number; created_at: string; }
interface PurpleLog { log_id: string; exercise_name: string; technique_id: string | null; red_action: string; outcome: string; logged_at: string; }
interface FindingRow { finding_id: string; title: string; severity: string; technique_id: string | null; status: string; cvss_score: number | null; }
interface HoneypotEvt { event_id: string; trap_name: string; trap_type: string; accessor_ip: string | null; triggered_at: string; }
interface Stats { emulation_plans: number; confirmed_hypotheses: number; open_findings: number; critical_open_findings: number; honeypot_triggers: number; seeded_techniques: number; detection_rules: number; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
const SEV: Record<string, string> = {
  critical: "text-red-400 border-red-500/30", high: "text-orange-400 border-orange-500/25",
  medium: "text-amber-400 border-amber-500/20", low: "text-emerald-400 border-emerald-500/15",
};
const OUTCOME_STYLE: Record<string, string> = {
  detected: "text-emerald-400 border-emerald-500/25", missed: "text-red-400 border-red-500/25",
  partial: "text-amber-400 border-amber-500/20", blocked: "text-sky-400 border-sky-500/20",
};
const PHASE_STYLE: Record<string, string> = {
  planning: "text-white/30 border-white/8", reconnaissance: "text-amber-400 border-amber-500/20",
  execution: "text-orange-400 border-orange-500/25", "post-ex": "text-red-400 border-red-500/25",
  reporting: "text-emerald-400 border-emerald-500/20",
};

export default function AdversarialBehaviorMonitor() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [techniques, setTechniques] = useState<Technique[]>([]);
  const [rules, setRules] = useState<DetectionRule[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [purpleLogs, setPurpleLogs] = useState<PurpleLog[]>([]);
  const [findings, setFindings] = useState<FindingRow[]>([]);
  const [honeypot, setHoneypot] = useState<HoneypotEvt[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"techniques"|"plans"|"purple"|"findings"|"deception">("techniques");

  // Plan form
  const [planForm, setPlanForm] = useState({ name: "", threat_actor: "", techniques: "" });
  const [planResult, setPlanResult] = useState<string | null>(null);

  // Purple team form
  const [ptForm, setPtForm] = useState({ exercise_name: "", technique_id: "", red_action: "", blue_detection: "", outcome: "missed" });
  const [ptResult, setPtResult] = useState<string | null>(null);

  // Finding form
  const [findForm, setFindForm] = useState({ technique_id: "", title: "", severity: "medium", cvss_score: "", description: "" });
  const [findResult, setFindResult] = useState<string | null>(null);

  // Honeypot form
  const [hpForm, setHpForm] = useState({ trap_name: "", trap_type: "file", accessor_ip: "", technique_id: "" });
  const [hpResult, setHpResult] = useState<string | null>(null);

  // Tactic filter
  const [tacticFilter, setTacticFilter] = useState("");

  const load = useCallback(async () => {
    try {
      const [sd, td, rd, pd, ld, fd, hd] = await Promise.all([
        fetch(`${BASE}/abm/stats`).then(r => r.json()),
        fetch(`${BASE}/abm/techniques?tactic=${encodeURIComponent(tacticFilter)}`).then(r => r.json()),
        fetch(`${BASE}/abm/rules`).then(r => r.json()),
        fetch(`${BASE}/abm/plans`).then(r => r.json()),
        fetch(`${BASE}/abm/purple`).then(r => r.json()),
        fetch(`${BASE}/abm/findings`).then(r => r.json()),
        fetch(`${BASE}/abm/honeypot`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setTechniques((td.techniques ?? []) as Technique[]);
      setRules((rd.rules ?? []) as DetectionRule[]);
      setPlans((pd.plans ?? []) as PlanRow[]);
      setPurpleLogs((ld.logs ?? []) as PurpleLog[]);
      setFindings((fd.findings ?? []) as FindingRow[]);
      setHoneypot((hd.events ?? []) as HoneypotEvt[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, [tacticFilter]);

  useEffect(() => { load(); }, [load]);

  async function createPlan() {
    if (!planForm.name) return;
    const techniques = planForm.techniques.split(",").map(s => s.trim()).filter(Boolean);
    const r = await fetch(`${BASE}/abm/plans`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: planForm.name, threat_actor: planForm.threat_actor, techniques }),
    }).then(d => d.json()) as { plan_id?: string };
    setPlanResult(`Plan: ${r.plan_id}`);
    await load();
  }

  async function logPurple() {
    if (!ptForm.exercise_name || !ptForm.red_action) return;
    const r = await fetch(`${BASE}/abm/purple`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ptForm),
    }).then(d => d.json()) as { log_id?: string };
    setPtResult(`Log: ${r.log_id} · ${ptForm.outcome}`);
    await load();
  }

  async function addFinding() {
    if (!findForm.title) return;
    const r = await fetch(`${BASE}/abm/findings`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...findForm, cvss_score: findForm.cvss_score ? Number(findForm.cvss_score) : undefined }),
    }).then(d => d.json()) as { finding_id?: string };
    setFindResult(`Finding: ${r.finding_id}`);
    await load();
  }

  async function addHoneypot() {
    if (!hpForm.trap_name) return;
    const r = await fetch(`${BASE}/abm/honeypot`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(hpForm),
    }).then(d => d.json()) as { event_id?: string };
    setHpResult(`Event: ${r.event_id}`);
    await load();
  }

  const TABS = ["techniques","plans","purple","findings","deception"] as const;
  const TACTICS = ["","Initial Access","Execution","Persistence","Privilege Escalation","Defense Evasion","Credential Access","Discovery","Lateral Movement","Collection","Exfiltration","C2","Impact"];
  const OUTCOMES = ["detected","missed","partial","blocked"] as const;
  const TRAP_TYPES = ["file","credential","network","api","host"] as const;

  return (
    <>
      <SiteMeta title="Adversarial Behavior Monitor · GP" description="FAM-ABM — 20 ATT&CK techniques, emulation planner, purple team, red team findings, honeypot, dwell-time. MITRE ATT&CK v14." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-ABM · GP-#2625–#2634 · GP-NP-169</p>
          <h1 className="text-2xl font-bold">Adversarial Behavior Monitor</h1>
          <p className="text-white/40 text-sm mt-1">20 ATT&CK techniques · 10 detection rules · Emulation planner · Purple team · Red team findings · Honeypot traps · Dwell-time analytics · MITRE ATT&CK v14 · NIST SP 800-115 · CA-8</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-red-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading adversarial posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-8">
                {[
                  { label: "ATT&CK Techniques", value: stats.seeded_techniques,        color: "text-white/40" },
                  { label: "Detection Rules",    value: stats.detection_rules,          color: "text-sky-400" },
                  { label: "Emulation Plans",    value: stats.emulation_plans,          color: "text-white/30" },
                  { label: "Confirmed Hunts",    value: stats.confirmed_hypotheses,     color: stats.confirmed_hypotheses > 0 ? "text-amber-400" : "text-white/20" },
                  { label: "Open Findings",      value: stats.open_findings,            color: stats.open_findings > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Critical Findings",  value: stats.critical_open_findings,   color: stats.critical_open_findings > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Honeypot Triggers",  value: stats.honeypot_triggers,        color: stats.honeypot_triggers > 0 ? "text-amber-400" : "text-white/20" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-lg font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-red-400 text-red-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Techniques */}
            {tab === "techniques" && (
              <div>
                <div className="flex gap-3 items-center mb-4">
                  <p className="text-sm text-white/40">ABMA · {techniques.length} ATT&CK Techniques</p>
                  <select value={tacticFilter} onChange={e => setTacticFilter(e.target.value)}
                    className="ml-auto bg-white/5 border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none">
                    {TACTICS.map(t => <option key={t} value={t}>{t || "All Tactics"}</option>)}
                  </select>
                </div>
                <p className="text-[10px] font-mono text-white/20 mb-3 uppercase tracking-widest">ABMC · Detection Rules</p>
                <div className="grid sm:grid-cols-2 gap-2 mb-6">
                  {rules.map(r => (
                    <div key={r.rule_id} className={`border rounded-xl p-3 ${r.severity === "critical" ? "border-red-500/25" : r.severity === "high" ? "border-orange-500/20" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV[r.severity] ?? ""}`}>{r.severity}</span>
                        <span className="text-[9px] font-mono text-white/20">{r.technique_id}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{r.name}</p>
                      <p className="text-[9px] font-mono text-white/20 mt-0.5 truncate">Logic: {r.logic}</p>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] font-mono text-white/20 mb-3 uppercase tracking-widest">ATT&CK Techniques</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {techniques.map(t => (
                    <div key={t.id} className="border border-white/8 rounded-xl p-3">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-[9px] font-mono text-red-400/60 border border-red-500/15 px-1 py-0.5 rounded">{t.id}</span>
                        <span className="text-[9px] font-mono text-white/20">{t.tactic}</span>
                      </div>
                      <p className="text-[10px] font-semibold text-white/50">{t.name}</p>
                      <p className="text-[9px] text-white/20 truncate">{t.detection}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Emulation Plans */}
            {tab === "plans" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ABMB · Adversary Emulation Planner — {plans.length} plans</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Create Emulation Plan</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={planForm.name} onChange={e => setPlanForm(p => ({ ...p, name: e.target.value }))}
                      placeholder="Plan name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <input type="text" value={planForm.threat_actor} onChange={e => setPlanForm(p => ({ ...p, threat_actor: e.target.value }))}
                      placeholder="Threat actor (APT29, FIN7…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={planForm.techniques} onChange={e => setPlanForm(p => ({ ...p, techniques: e.target.value }))}
                      placeholder="Technique IDs (T1566,T1059…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={createPlan} disabled={!planForm.name}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/20 transition-all disabled:opacity-50">
                    Create Plan (ABMB) — NIST SP 800-115
                  </button>
                  {planResult && <p className="text-xs text-emerald-400 font-mono">{planResult}</p>}
                </div>
                <div className="space-y-2">
                  {plans.map(p => (
                    <div key={p.plan_id} className="border border-white/8 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${PHASE_STYLE[p.phase] ?? "text-white/20 border-white/8"}`}>{p.phase}</span>
                        {p.threat_actor && <span className="text-[9px] font-mono text-orange-400/50">{p.threat_actor}</span>}
                        <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(p.created_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{p.name}</p>
                      <p className="text-[9px] font-mono text-white/15">{p.plan_id}</p>
                    </div>
                  ))}
                  {plans.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No emulation plans yet.</div>}
                </div>
              </div>
            )}

            {/* Purple Team */}
            {tab === "purple" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ABME · Purple Team Tracker — {purpleLogs.length} exercises logged</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Purple Team Exercise</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={ptForm.exercise_name} onChange={e => setPtForm(p => ({ ...p, exercise_name: e.target.value }))}
                      placeholder="Exercise name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <input type="text" value={ptForm.technique_id} onChange={e => setPtForm(p => ({ ...p, technique_id: e.target.value }))}
                      placeholder="ATT&CK Technique ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={ptForm.red_action} onChange={e => setPtForm(p => ({ ...p, red_action: e.target.value }))}
                      placeholder="Red team action" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={ptForm.blue_detection} onChange={e => setPtForm(p => ({ ...p, blue_detection: e.target.value }))}
                      placeholder="Blue team detection (if any)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={ptForm.outcome} onChange={e => setPtForm(p => ({ ...p, outcome: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {OUTCOMES.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  <button onClick={logPurple} disabled={!ptForm.exercise_name || !ptForm.red_action}
                    className="py-2 px-5 bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-mono rounded-lg hover:bg-amber-500/25 transition-all disabled:opacity-50">
                    Log Exercise (ABME)
                  </button>
                  {ptResult && <p className="text-xs text-emerald-400 font-mono">{ptResult}</p>}
                </div>
                <div className="space-y-2">
                  {purpleLogs.map(l => (
                    <div key={l.log_id} className="border border-white/8 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${OUTCOME_STYLE[l.outcome] ?? "text-white/20 border-white/8"}`}>{l.outcome}</span>
                        {l.technique_id && <span className="text-[9px] font-mono text-red-400/40">{l.technique_id}</span>}
                        <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(l.logged_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{l.exercise_name}</p>
                      <p className="text-[9px] text-white/30">Red: {l.red_action}</p>
                    </div>
                  ))}
                  {purpleLogs.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No purple team exercises logged.</div>}
                </div>
              </div>
            )}

            {/* Findings */}
            {tab === "findings" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ABMF · Red Team Finding Log — {findings.length} findings</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Finding</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={findForm.technique_id} onChange={e => setFindForm(p => ({ ...p, technique_id: e.target.value }))}
                      placeholder="ATT&CK ID (T1566…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <input type="text" value={findForm.title} onChange={e => setFindForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Finding title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={findForm.severity} onChange={e => setFindForm(p => ({ ...p, severity: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="number" min="0" max="10" step="0.1" value={findForm.cvss_score} onChange={e => setFindForm(p => ({ ...p, cvss_score: e.target.value }))}
                      placeholder="CVSS score (0–10)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <textarea value={findForm.description} onChange={e => setFindForm(p => ({ ...p, description: e.target.value }))} rows={2}
                      placeholder="Description" className="col-span-2 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={addFinding} disabled={!findForm.title}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/20 transition-all disabled:opacity-50">
                    Log Finding (ABMF) — NIST CA-8
                  </button>
                  {findResult && <p className="text-xs text-emerald-400 font-mono">{findResult}</p>}
                </div>
                <div className="space-y-2">
                  {findings.map(f => (
                    <div key={f.finding_id} className={`border rounded-xl p-4 ${f.severity === "critical" ? "border-red-500/30" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV[f.severity] ?? ""}`}>{f.severity}</span>
                        {f.technique_id && <span className="text-[9px] font-mono text-red-400/40">{f.technique_id}</span>}
                        {f.cvss_score !== null && <span className="text-[9px] font-mono text-white/20">CVSS {f.cvss_score}</span>}
                        <span className={`text-[9px] font-mono border px-1 py-0.5 rounded ml-auto ${f.status === "open" ? "text-amber-400 border-amber-500/20" : "text-emerald-400 border-emerald-500/15"}`}>{f.status}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{f.title}</p>
                    </div>
                  ))}
                  {findings.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No findings logged yet.</div>}
                </div>
              </div>
            )}

            {/* Deception / Honeypot */}
            {tab === "deception" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ABMG · Deception Technology Monitor — {honeypot.length} triggers</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Log Honeypot Trigger</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={hpForm.trap_name} onChange={e => setHpForm(p => ({ ...p, trap_name: e.target.value }))}
                      placeholder="Trap name (e.g. credentials.txt)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <select value={hpForm.trap_type} onChange={e => setHpForm(p => ({ ...p, trap_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {TRAP_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={hpForm.accessor_ip} onChange={e => setHpForm(p => ({ ...p, accessor_ip: e.target.value }))}
                      placeholder="Accessor IP (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={hpForm.technique_id} onChange={e => setHpForm(p => ({ ...p, technique_id: e.target.value }))}
                      placeholder="ATT&CK technique ID (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={addHoneypot} disabled={!hpForm.trap_name}
                    className="py-2 px-5 bg-amber-500/10 border border-amber-500/20 text-amber-400/80 text-xs font-mono rounded-lg hover:bg-amber-500/20 transition-all disabled:opacity-50">
                    Log Honeypot Trigger (ABMG)
                  </button>
                  {hpResult && <p className="text-xs text-emerald-400 font-mono">{hpResult}</p>}
                </div>
                <div className="space-y-2">
                  {honeypot.map(e => (
                    <div key={e.event_id} className="border border-amber-500/15 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono border border-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded">{e.trap_type}</span>
                        <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(e.triggered_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-amber-300/70">⚠ {e.trap_name}</p>
                      {e.accessor_ip && <p className="text-[9px] font-mono text-white/30">IP: {e.accessor_ip}</p>}
                    </div>
                  ))}
                  {honeypot.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No honeypot triggers yet.</div>}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-ABM Invention Manifest · GP-NP-169</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["ABMA","GP-#2625","ATT&CK Technique Library — 20 seeded T-codes across 11 tactics"],
                  ["ABMB","GP-#2626","Adversary Emulation Planner — scenario + threat actor + technique chain"],
                  ["ABMC","GP-#2627","Behavioral Detection Rule Engine — 10 seeded SIEM-ready detection rules"],
                  ["ABMD","GP-#2628","Hunt Hypothesis Builder — hypothesis registry with evidence log"],
                  ["ABME","GP-#2629","Purple Team Tracker — red action / blue detection / outcome log"],
                  ["ABMF","GP-#2630","Red Team Finding Log — finding + CVSS + technique ID + remediation"],
                  ["ABMG","GP-#2631","Deception Technology Monitor — honeypot trap access event log"],
                  ["ABMH","GP-#2632","Dwell-Time Analytics — initial access→detected→contained timeline"],
                  ["ABMI","GP-#2633","Behavior-Based Alert Correlator — multi-event rule correlation + verdict"],
                  ["ABMJ","GP-#2634","Adversarial Evidence Bundle — CRTA-sealed adversarial behavior report"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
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
