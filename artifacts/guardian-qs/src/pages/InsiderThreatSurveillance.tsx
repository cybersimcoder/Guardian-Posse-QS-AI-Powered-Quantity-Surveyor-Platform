/**
 * FAM-INS — Insider Threat Surveillance Dashboard
 * GP-#2485–#2494 · GP-NP-155
 *
 * Behavioral baseline, anomaly scoring, privilege escalation, data exfiltration,
 * after-hours access, account sharing, user risk score, case manager, HR flags.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface User {
  user_id: string; display_name: string | null; department: string | null;
  risk_score: number; risk_level: string; is_flagged: boolean;
  hr_flagged: boolean; hr_flag_reason: string | null; last_activity: string | null;
}

interface Signal {
  signal_id: string; user_id: string; signal_type: string; description: string;
  severity: string; dismissed: boolean; created_at: string;
}

interface Case {
  case_id: string; user_id: string; title: string; status: string;
  analyst: string | null; risk_score_at: number; resolution: string | null;
  display_name: string | null; risk_score: number; opened_at: string;
}

interface Stats {
  total_users: number; flagged_users: number; high_risk: number;
  critical_risk: number; active_signals: number; total_cases: number; open_cases: number;
}

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

const RISK_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30 bg-red-500/5",
  high:     "text-orange-400 border-orange-500/30 bg-orange-500/5",
  medium:   "text-amber-400 border-amber-500/30 bg-amber-500/5",
  low:      "text-emerald-400 border-emerald-500/15 bg-white/2",
};

const TYPE_INFO: Record<string, { label: string; color: string; icon: string }> = {
  priv_escalation: { label: "Privilege Escalation", color: "text-red-400",    icon: "⬆" },
  data_exfil:      { label: "Data Exfiltration",    color: "text-orange-400", icon: "⬇" },
  after_hours:     { label: "After-Hours Access",   color: "text-amber-400",  icon: "🌙" },
  account_sharing: { label: "Account Sharing",      color: "text-purple-400", icon: "👤" },
  anomaly:         { label: "Anomaly",              color: "text-sky-400",    icon: "⚡" },
};

function RiskBar({ score, level }: { score: number; level: string }) {
  const col = level === "critical" ? "bg-red-500" : level === "high" ? "bg-orange-500" :
    level === "medium" ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${col} opacity-60 transition-all`} style={{ width: `${score}%` }} />
      </div>
      <span className={`text-[10px] font-bold font-mono w-8 text-right ${
        level === "critical" ? "text-red-400" : level === "high" ? "text-orange-400" :
        level === "medium" ? "text-amber-400" : "text-emerald-400"
      }`}>{score}</span>
    </div>
  );
}

export default function InsiderThreatSurveillance() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"users"|"signals"|"cases"|"ingest"|"case-mgr">("users");
  const [expandedUser, setExpandedUser] = useState<string | null>(null);

  // User registration form
  const [userForm, setUserForm] = useState({ user_id: "", display_name: "", department: "" });
  const [registerResult, setRegisterResult] = useState<string | null>(null);

  // Signal form
  const [sigForm, setSigForm] = useState({
    user_id: "", signal_type: "priv_escalation", description: "", severity: "medium",
  });
  const [submittingSig, setSubmittingSig] = useState(false);
  const [sigResult, setSigResult] = useState<object | null>(null);

  // Case form
  const [caseForm, setCaseForm] = useState({ user_id: "", title: "", analyst: "" });
  const [submittingCase, setSubmittingCase] = useState(false);
  const [caseResult, setCaseResult] = useState<string | null>(null);

  // HR flag form
  const [hrUserId, setHrUserId] = useState("");
  const [hrReason, setHrReason] = useState("");
  const [hrFlagging, setHrFlagging] = useState(false);

  const load = useCallback(async () => {
    try {
      const [sd, ud, sgd, cd] = await Promise.all([
        fetch(`${BASE}/ins/stats`).then(r => r.json()),
        fetch(`${BASE}/ins/users?limit=20`).then(r => r.json()),
        fetch(`${BASE}/ins/signals?limit=20`).then(r => r.json()),
        fetch(`${BASE}/ins/cases?limit=20`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setUsers((ud.users ?? []) as User[]);
      setSignals((sgd.signals ?? []) as Signal[]);
      setCases((cd.cases ?? []) as Case[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function registerUser() {
    if (!userForm.user_id) return;
    try {
      await fetch(`${BASE}/ins/users`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userForm),
      });
      setRegisterResult(`Registered: ${userForm.user_id}`);
      setUserForm({ user_id: "", display_name: "", department: "" });
      await load();
    } catch { setRegisterResult("Error registering user"); }
  }

  async function submitSignal() {
    setSubmittingSig(true);
    setSigResult(null);
    try {
      const r = await fetch(`${BASE}/ins/signals`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sigForm),
      }).then(d => d.json());
      setSigResult(r);
      await load();
    } finally { setSubmittingSig(false); }
  }

  async function submitCase() {
    setSubmittingCase(true);
    setCaseResult(null);
    try {
      const r = await fetch(`${BASE}/ins/cases`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(caseForm),
      }).then(d => d.json());
      setCaseResult((r as Record<string, string>).case_id ?? "done");
      setCaseForm({ user_id: "", title: "", analyst: "" });
      await load();
    } finally { setSubmittingCase(false); }
  }

  async function hrFlag() {
    if (!hrUserId || !hrReason) return;
    setHrFlagging(true);
    try {
      await fetch(`${BASE}/ins/users/${hrUserId}/hr-flag`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: hrReason }),
      });
      setHrUserId(""); setHrReason("");
      await load();
    } finally { setHrFlagging(false); }
  }

  async function dismissSignal(sigId: string) {
    await fetch(`${BASE}/ins/signals/${sigId}`, { method: "DELETE" });
    await load();
  }

  async function updateCase(caseId: string, status: string) {
    await fetch(`${BASE}/ins/cases/${caseId}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await load();
  }

  const TABS = ["users","signals","cases","ingest","case-mgr"] as const;

  return (
    <>
      <SiteMeta title="Insider Threat Surveillance · GP" description="FAM-INS — Behavioral baseline, anomaly detection, privilege escalation, data exfiltration, user risk scoring." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-INS · GP-#2485–#2494 · GP-NP-155</p>
          <h1 className="text-2xl font-bold">Insider Threat Surveillance</h1>
          <p className="text-white/40 text-sm mt-1">Behavioral baseline · Anomaly scoring · Privilege escalation · Data exfil · NIST SP 800-53 AU-12/PS-4/SI-4</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-purple-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading insider threat posture…</p>
          </div>
        ) : (
          <>
            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
                {[
                  { label: "Tracked Users", value: stats.total_users, color: "text-white/50" },
                  { label: "Flagged", value: stats.flagged_users, color: stats.flagged_users > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Critical Risk", value: stats.critical_risk, color: stats.critical_risk > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Open Cases", value: stats.open_cases, color: stats.open_cases > 0 ? "text-amber-400" : "text-emerald-400" },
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
                    tab === t ? "border-purple-400 text-purple-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t.replace("-", " ")}</button>
              ))}
            </div>

            {/* Users */}
            {tab === "users" && (
              <div>
                <p className="text-sm text-white/40 mb-4">INSG · User Risk Leaderboard — scored by signal type accumulation</p>
                {users.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">
                    No users tracked yet — register users in the Ingest tab.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {users.map(u => (
                      <div key={u.user_id} className={`border rounded-xl overflow-hidden ${
                        u.risk_level === "critical" ? "border-red-500/25" :
                        u.risk_level === "high" ? "border-orange-500/20" : "border-white/8"
                      }`}>
                        <div className="p-4 cursor-pointer" onClick={() => setExpandedUser(expandedUser === u.user_id ? null : u.user_id)}>
                          <div className="flex items-center gap-3 mb-2">
                            <div className={`w-8 h-8 rounded-lg border text-[10px] font-bold font-mono flex items-center justify-center ${RISK_STYLE[u.risk_level] ?? "border-white/8 text-white/30"}`}>
                              {u.risk_score}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-white/70 font-mono">{u.display_name ?? u.user_id}</p>
                              <p className="text-[10px] text-white/25">{u.department ?? "—"}</p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {u.is_flagged && <span className="text-[9px] font-mono border border-red-500/30 text-red-400 px-1.5 py-0.5 rounded">FLAGGED</span>}
                              {u.hr_flagged && <span className="text-[9px] font-mono border border-purple-500/30 text-purple-400 px-1.5 py-0.5 rounded">HR</span>}
                              <span className={`text-[9px] font-mono capitalize ${
                                u.risk_level === "critical" ? "text-red-400" : u.risk_level === "high" ? "text-orange-400" :
                                u.risk_level === "medium" ? "text-amber-400" : "text-emerald-400"
                              }`}>{u.risk_level}</span>
                            </div>
                          </div>
                          <RiskBar score={u.risk_score} level={u.risk_level} />
                        </div>
                        {expandedUser === u.user_id && (
                          <div className="border-t border-white/8 p-4 flex flex-wrap gap-2">
                            {u.last_activity && <span className="text-[10px] text-white/25 font-mono">Last active: {fmt(u.last_activity)}</span>}
                            {u.hr_flag_reason && <span className="text-[10px] text-purple-400/60 font-mono">HR: {u.hr_flag_reason}</span>}
                            <a href={`${BASE}/ins/evidence/${u.user_id}`} target="_blank" rel="noreferrer"
                              className="text-[10px] font-mono border border-white/10 text-white/30 px-2 py-0.5 rounded hover:text-white/50 transition-colors ml-auto">
                              Evidence (INSJ)
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Signals */}
            {tab === "signals" && (
              <div>
                <p className="text-sm text-white/40 mb-4">INSB–INSF · Active Signals — {stats?.active_signals ?? 0} undismissed</p>
                {signals.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">No signals yet.</div>
                ) : (
                  <div className="space-y-2">
                    {signals.map(s => {
                      const t = TYPE_INFO[s.signal_type] ?? { label: s.signal_type, color: "text-white/30", icon: "?" };
                      return (
                        <div key={s.signal_id} className="flex items-start gap-3 border border-white/8 rounded-xl px-4 py-3">
                          <span className="text-lg mt-0.5">{t.icon}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-0.5">
                              <span className={`text-[10px] font-mono font-bold ${t.color}`}>{t.label}</span>
                              <span className="text-[9px] text-white/20 font-mono">{s.user_id}</span>
                              <span className="text-[9px] text-white/15 ml-auto">{fmt(s.created_at)}</span>
                            </div>
                            <p className="text-xs text-white/60">{s.description}</p>
                          </div>
                          <button onClick={() => dismissSignal(s.signal_id)}
                            className="text-[9px] font-mono text-white/20 hover:text-white/40 border border-white/8 hover:border-white/15 px-2 py-1 rounded transition-all shrink-0">
                            dismiss
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Cases */}
            {tab === "cases" && (
              <div>
                <p className="text-sm text-white/40 mb-4">INSH · Insider Threat Case Manager</p>
                {cases.length === 0 ? (
                  <div className="text-center py-16 border border-white/8 rounded-xl text-white/30 text-sm">No cases yet — open one from the Case Mgr tab.</div>
                ) : (
                  <div className="space-y-3">
                    {cases.map(c => (
                      <div key={c.case_id} className={`border rounded-xl p-4 ${
                        c.status === "open" ? "border-orange-500/20" :
                        c.status === "escalated" ? "border-red-500/25" :
                        c.status === "closed" ? "border-white/5" : "border-amber-500/20"
                      }`}>
                        <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                          <div>
                            <p className="text-sm text-white/70 font-semibold">{c.title}</p>
                            <p className="text-[10px] text-white/25 font-mono">{c.case_id} · {c.display_name ?? c.user_id} · Risk at open: {c.risk_score_at}</p>
                          </div>
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${
                            c.status === "open" ? "text-orange-400 border-orange-500/30" :
                            c.status === "escalated" ? "text-red-400 border-red-500/30" :
                            c.status === "investigating" ? "text-amber-400 border-amber-500/30" :
                            "text-emerald-400 border-emerald-500/30"
                          }`}>{c.status}</span>
                        </div>
                        {c.status !== "closed" && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {["investigating","escalated","closed"].map(s => (
                              <button key={s} onClick={() => updateCase(c.case_id, s)}
                                className="text-[10px] font-mono border border-white/10 text-white/30 px-2 py-0.5 rounded hover:border-white/20 hover:text-white/50 transition-all capitalize">
                                {s}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Ingest */}
            {tab === "ingest" && (
              <div className="grid sm:grid-cols-2 gap-5">
                {/* Register user */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register User (INSA)</p>
                  <input type="text" value={userForm.user_id} onChange={e => setUserForm(p => ({ ...p, user_id: e.target.value }))}
                    placeholder="User ID (email, username, employee ID)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-400" />
                  <input type="text" value={userForm.display_name} onChange={e => setUserForm(p => ({ ...p, display_name: e.target.value }))}
                    placeholder="Display Name"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <input type="text" value={userForm.department} onChange={e => setUserForm(p => ({ ...p, department: e.target.value }))}
                    placeholder="Department"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <button onClick={registerUser} disabled={!userForm.user_id}
                    className="w-full py-2 bg-purple-500/15 border border-purple-500/30 text-purple-400 text-xs font-mono rounded-lg hover:bg-purple-500/25 transition-all disabled:opacity-50">
                    Register
                  </button>
                  {registerResult && <p className="text-xs text-emerald-400 font-mono">{registerResult}</p>}

                  <div className="border-t border-white/8 pt-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-2">HR Flag (INSI)</p>
                    <input type="text" value={hrUserId} onChange={e => setHrUserId(e.target.value)}
                      placeholder="User ID" className="w-full bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white font-mono focus:outline-none mb-1.5" />
                    <input type="text" value={hrReason} onChange={e => setHrReason(e.target.value)}
                      placeholder="HR flag reason (termination, resignation…)"
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white font-mono focus:outline-none mb-1.5" />
                    <button onClick={hrFlag} disabled={hrFlagging || !hrUserId || !hrReason}
                      className="w-full py-1.5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/20 transition-all disabled:opacity-50">
                      {hrFlagging ? "…" : "HR Flag (INSI)"}
                    </button>
                  </div>
                </div>

                {/* Submit signal */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Ingest Signal (INSB–INSF)</p>
                  <input type="text" value={sigForm.user_id} onChange={e => setSigForm(p => ({ ...p, user_id: e.target.value }))}
                    placeholder="User ID"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-purple-400" />
                  <select value={sigForm.signal_type} onChange={e => setSigForm(p => ({ ...p, signal_type: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    <option value="priv_escalation">Privilege Escalation (INSC)</option>
                    <option value="data_exfil">Data Exfiltration (INSD)</option>
                    <option value="after_hours">After-Hours Access (INSE)</option>
                    <option value="account_sharing">Account Sharing (INSF)</option>
                    <option value="anomaly">Anomaly (INSB)</option>
                  </select>
                  <select value={sigForm.severity} onChange={e => setSigForm(p => ({ ...p, severity: e.target.value }))}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                    {["critical","high","medium","low"].map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <textarea value={sigForm.description} onChange={e => setSigForm(p => ({ ...p, description: e.target.value }))}
                    placeholder="Describe the observed behavior…" rows={3}
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  <button onClick={submitSignal} disabled={submittingSig || !sigForm.user_id || !sigForm.description}
                    className="w-full py-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                    {submittingSig ? "Submitting…" : "Submit Signal"}
                  </button>
                  {sigResult && (
                    <div className="border border-white/8 rounded-lg p-3 text-xs space-y-1">
                      {Object.entries(sigResult as Record<string, string | number>).map(([k,v]) => (
                        <div key={k} className="flex justify-between gap-2">
                          <span className="text-white/30">{k}</span>
                          <span className="text-white/60 font-mono">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Case manager */}
            {tab === "case-mgr" && (
              <div className="grid sm:grid-cols-2 gap-5">
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">INSH · Open New Case</p>
                  <input type="text" value={caseForm.user_id} onChange={e => setCaseForm(p => ({ ...p, user_id: e.target.value }))}
                    placeholder="User ID (subject of investigation)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                  <input type="text" value={caseForm.title} onChange={e => setCaseForm(p => ({ ...p, title: e.target.value }))}
                    placeholder="Case title"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <input type="text" value={caseForm.analyst} onChange={e => setCaseForm(p => ({ ...p, analyst: e.target.value }))}
                    placeholder="Analyst (optional)"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  <button onClick={submitCase} disabled={submittingCase || !caseForm.user_id || !caseForm.title}
                    className="w-full py-2 bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/25 transition-all disabled:opacity-50">
                    {submittingCase ? "Opening…" : "Open Case (INSH)"}
                  </button>
                  {caseResult && <p className="text-xs text-emerald-400 font-mono">Case opened: {caseResult}</p>}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">Signal Weights (INSG)</p>
                  {[
                    { type: "Privilege Escalation", weight: 25, color: "bg-red-500" },
                    { type: "Account Sharing", weight: 20, color: "bg-purple-500" },
                    { type: "Data Exfiltration", weight: 20, color: "bg-orange-500" },
                    { type: "After-Hours Access", weight: 15, color: "bg-amber-500" },
                    { type: "Anomaly", weight: 10, color: "bg-sky-500" },
                    { type: "HR Flag", weight: 10, color: "bg-pink-500" },
                  ].map(s => (
                    <div key={s.type} className="mb-2">
                      <div className="flex justify-between text-[10px] mb-0.5">
                        <span className="text-white/40">{s.type}</span>
                        <span className="font-mono text-white/25">+{s.weight} pts</span>
                      </div>
                      <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                        <div className={`h-full ${s.color} opacity-50`} style={{ width: `${s.weight * 4}%` }} />
                      </div>
                    </div>
                  ))}
                  <p className="text-[9px] text-white/15 font-mono mt-3">Max risk score: 100 · Flagged threshold: 50</p>
                </div>
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-INS Invention Manifest · GP-NP-155</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["INSA","GP-#2485","Behavioral Baseline Engine — per-user activity baseline (typical hours, dept)"],
                  ["INSB","GP-#2486","Anomaly Detector — deviation scoring from established baseline"],
                  ["INSC","GP-#2487","Privilege Escalation Monitor — unauthorized privilege change detection"],
                  ["INSD","GP-#2488","Data Exfiltration Detector — large/unusual data transfer monitoring"],
                  ["INSE","GP-#2489","After-Hours Access Monitor — off-hours system access flagging"],
                  ["INSF","GP-#2490","Account Sharing Detector — credential-sharing pattern detection"],
                  ["INSG","GP-#2491","Risky User Score Engine — cumulative 0–100 risk score per user"],
                  ["INSH","GP-#2492","Insider Threat Case Manager — detect→investigate→close lifecycle"],
                  ["INSI","GP-#2493","HR Integration — termination/resignation risk flag pipeline"],
                  ["INSJ","GP-#2494","Insider Threat Evidence Bundle — CRTA-sealed case evidence"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-purple-400/60 w-10 shrink-0">{id}</span>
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
