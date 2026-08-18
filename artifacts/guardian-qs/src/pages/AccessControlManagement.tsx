/**
 * FAM-ACM — Access Control Management Dashboard
 * GP-#2535–#2544 · GP-NP-160
 *
 * RBAC engine, PAM sessions, JIT access workflow, access reviews,
 * orphaned account detection, SoD conflict checker, least-privilege scoring,
 * privileged account inventory, identity governance report.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Role { role_id: string; name: string; is_privileged: boolean; permissions: string[]; }
interface Assignment { assignment_id: string; user_id: string; role_id: string; role_name: string; is_privileged: boolean; is_active: boolean; created_at: string; }
interface JitRequest { request_id: string; user_id: string; role_id: string; reason: string; duration_min: number; status: string; requested_at: string; }
interface PamSession { session_id: string; user_id: string; role_name: string; target_system: string | null; is_active: boolean; started_at: string; duration_min: number | null; }
interface Stats {
  total_assignments: number; active_assignments: number;
  total_accounts: number; orphaned_accounts: number; privileged_accounts: number;
  pending_jit: number; active_pam_sessions: number;
}
interface Governance {
  roles: { total: number; privileged: number };
  accounts: { total: number; orphaned: number; privileged_without_mfa: number };
  jit: { pending: number };
  pam: { active_sessions: number };
  open_issues: string[]; posture: string; receipt_crta: string;
}

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}

const PRIV_STYLE = "text-red-400 border-red-500/30 bg-red-500/5";
const JIT_STYLE: Record<string, string> = {
  pending:  "text-amber-400 border-amber-500/30",
  approved: "text-emerald-400 border-emerald-500/30",
  denied:   "text-red-400 border-red-500/30",
  expired:  "text-white/25 border-white/10",
};

export default function AccessControlManagement() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [jitReqs, setJitReqs] = useState<JitRequest[]>([]);
  const [pamSessions, setPamSessions] = useState<PamSession[]>([]);
  const [governance, setGovernance] = useState<Governance | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"roles"|"jit"|"pam"|"governance"|"tools">("roles");

  // JIT form
  const [jitForm, setJitForm] = useState({ user_id: "", role_id: "", reason: "", duration_min: "60" });
  const [submittingJit, setSubmittingJit] = useState(false);
  const [jitResult, setJitResult] = useState<string | null>(null);

  // Assign form
  const [assignForm, setAssignForm] = useState({ user_id: "", role_id: "" });
  const [assignResult, setAssignResult] = useState<string | null>(null);

  // SoD check
  const [sodUserId, setSodUserId] = useState("");
  const [sodResult, setSodResult] = useState<{ assigned_roles: string[]; sod_conflicts: { role1: string; role2: string; description: string }[] } | null>(null);

  // PAM form
  const [pamForm, setPamForm] = useState({ user_id: "", role_id: "", target_system: "", reason: "", duration_min: "60" });
  const [pamResult, setPamResult] = useState<string | null>(null);

  // Privilege score
  const [privUserId, setPrivUserId] = useState("");
  const [privResult, setPrivResult] = useState<{ privilege_score: number; level: string; unique_permissions: number; role_count: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, rd, jd, psd, gd] = await Promise.all([
        fetch(`${BASE}/acm/stats`).then(r => r.json()),
        fetch(`${BASE}/acm/roles`).then(r => r.json()),
        fetch(`${BASE}/acm/jit?limit=20`).then(r => r.json()),
        fetch(`${BASE}/acm/pam-sessions?limit=10`).then(r => r.json()),
        fetch(`${BASE}/acm/governance-report`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setRoles((rd.roles ?? []) as Role[]);
      setJitReqs((jd.requests ?? []) as JitRequest[]);
      setPamSessions((psd.sessions ?? []) as PamSession[]);
      setGovernance(gd as Governance);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function submitJit() {
    setSubmittingJit(true); setJitResult(null);
    try {
      const r = await fetch(`${BASE}/acm/jit`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...jitForm, duration_min: Number(jitForm.duration_min) }),
      }).then(d => d.json()) as { request_id?: string };
      setJitResult(`JIT Requested: ${r.request_id}`);
      setJitForm({ user_id: "", role_id: "", reason: "", duration_min: "60" });
      await load();
    } finally { setSubmittingJit(false); }
  }

  async function approveJit(id: string, status: string) {
    await fetch(`${BASE}/acm/jit/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, approved_by: "system-admin" }),
    });
    await load();
  }

  async function assign() {
    if (!assignForm.user_id || !assignForm.role_id) return;
    const r = await fetch(`${BASE}/acm/assign`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(assignForm),
    }).then(d => d.json()) as { assignment_id?: string };
    setAssignResult(`Assigned: ${r.assignment_id}`);
    await load();
  }

  async function checkSod() {
    if (!sodUserId) return;
    const r = await fetch(`${BASE}/acm/sod-check/${sodUserId}`).then(d => d.json());
    setSodResult(r as typeof sodResult);
  }

  async function startPam() {
    const r = await fetch(`${BASE}/acm/pam-sessions`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...pamForm, duration_min: Number(pamForm.duration_min) }),
    }).then(d => d.json()) as { session_id?: string; ends_at?: string };
    setPamResult(`PAM Session: ${r.session_id} · Ends: ${fmt(r.ends_at ?? null)}`);
    await load();
  }

  async function endPam(id: string) {
    await fetch(`${BASE}/acm/pam-sessions/${id}/end`, { method: "POST" });
    await load();
  }

  async function scorePrivilege() {
    if (!privUserId) return;
    const r = await fetch(`${BASE}/acm/privilege-score/${privUserId}`).then(d => d.json());
    setPrivResult(r as typeof privResult);
  }

  const TABS = ["roles","jit","pam","governance","tools"] as const;

  return (
    <>
      <SiteMeta title="Access Control · GP" description="FAM-ACM — RBAC engine, PAM, JIT access, orphaned accounts, SoD conflicts, least-privilege scorer." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">

        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-ACM · GP-#2535–#2544 · GP-NP-160</p>
          <h1 className="text-2xl font-bold">Access Control Management</h1>
          <p className="text-white/40 text-sm mt-1">RBAC · PAM · JIT access · Orphaned accounts · SoD conflicts · NIST SP 800-53 AC-1–AC-20 · CMMC AC.1.001/AC.3.014</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-violet-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading access control posture…</p>
          </div>
        ) : (
          <>
            {/* Stats */}
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-8">
                {[
                  { label: "Assignments",    value: stats.active_assignments,  color: "text-white/50" },
                  { label: "Accounts",       value: stats.total_accounts,      color: "text-white/40" },
                  { label: "Orphaned",       value: stats.orphaned_accounts,   color: stats.orphaned_accounts > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Privileged",     value: stats.privileged_accounts, color: stats.privileged_accounts > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Pending JIT",    value: stats.pending_jit,         color: stats.pending_jit > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "PAM Sessions",   value: stats.active_pam_sessions, color: stats.active_pam_sessions > 0 ? "text-sky-400" : "text-white/30" },
                  { label: "Roles",          value: roles.length,              color: "text-white/40" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-lg font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Tabs */}
            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-violet-400 text-violet-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t.replace("-"," ")}</button>
              ))}
            </div>

            {/* Roles */}
            {tab === "roles" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ACMA · RBAC Role Catalog — {roles.filter(r => r.is_privileged).length} privileged</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {roles.map(r => (
                    <div key={r.role_id} className={`border rounded-xl p-4 ${r.is_privileged ? "border-red-500/20" : "border-white/8"}`}>
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <div className="flex items-center gap-2">
                            {r.is_privileged && <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${PRIV_STYLE}`}>PRIVILEGED</span>}
                            <span className="text-[10px] font-mono text-white/30">{r.role_id}</span>
                          </div>
                          <p className="text-sm text-white/70 font-semibold mt-0.5">{r.name}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {r.permissions?.slice(0,5).map(p => (
                          <span key={p} className="text-[9px] font-mono border border-white/8 text-white/25 px-1.5 py-0.5 rounded">{p}</span>
                        ))}
                        {(r.permissions?.length ?? 0) > 5 && <span className="text-[9px] text-white/15">+{r.permissions.length - 5}</span>}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Assign form */}
                <div className="mt-5 border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">ACMA · Assign Role</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={assignForm.user_id} onChange={e => setAssignForm(p => ({ ...p, user_id: e.target.value }))}
                      placeholder="User ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <select value={assignForm.role_id} onChange={e => setAssignForm(p => ({ ...p, role_id: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select role…</option>
                      {roles.map(r => <option key={r.role_id} value={r.role_id}>{r.name}{r.is_privileged ? " ★" : ""}</option>)}
                    </select>
                    <button onClick={assign} disabled={!assignForm.user_id || !assignForm.role_id}
                      className="py-2 bg-violet-500/15 border border-violet-500/30 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/25 transition-all disabled:opacity-50">
                      Assign (ACMA)
                    </button>
                  </div>
                  {assignResult && <p className="text-xs text-emerald-400 font-mono">{assignResult}</p>}
                </div>
              </div>
            )}

            {/* JIT */}
            {tab === "jit" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ACMC · JIT Access Request Workflow</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Request JIT Access</p>
                    <input type="text" value={jitForm.user_id} onChange={e => setJitForm(p => ({ ...p, user_id: e.target.value }))}
                      placeholder="User ID" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <select value={jitForm.role_id} onChange={e => setJitForm(p => ({ ...p, role_id: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select role…</option>
                      {roles.map(r => <option key={r.role_id} value={r.role_id}>{r.name}</option>)}
                    </select>
                    <textarea value={jitForm.reason} onChange={e => setJitForm(p => ({ ...p, reason: e.target.value }))}
                      placeholder="Business justification for temporary access…" rows={2}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                    <select value={jitForm.duration_min} onChange={e => setJitForm(p => ({ ...p, duration_min: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["15","30","60","120","240","480"].map(d => <option key={d} value={d}>{Number(d) >= 60 ? `${Number(d)/60}h` : `${d}m`}</option>)}
                    </select>
                    <button onClick={submitJit} disabled={submittingJit || !jitForm.user_id || !jitForm.role_id || !jitForm.reason}
                      className="w-full py-2 bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-mono rounded-lg hover:bg-amber-500/25 transition-all disabled:opacity-50">
                      {submittingJit ? "Submitting…" : "Request JIT Access"}
                    </button>
                    {jitResult && <p className="text-xs text-emerald-400 font-mono">{jitResult}</p>}
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">JIT Principles (NIST AC-6)</p>
                    {["Access granted only when needed","Time-bound with automatic expiry","Requires business justification","Approval workflow enforced","Full audit trail (CRTA-sealed)","Revoked immediately on expiry"].map((p, i) => (
                      <div key={`p-${i}`} className="flex items-center gap-2 mb-1.5">
                        <span className="text-violet-400 text-xs">✓</span>
                        <span className="text-[10px] text-white/40">{p}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  {jitReqs.map(j => (
                    <div key={j.request_id} className={`border rounded-xl p-4 flex items-start gap-3 ${j.status === "pending" ? "border-amber-500/20" : "border-white/8"}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${JIT_STYLE[j.status] ?? "text-white/30 border-white/8"}`}>{j.status}</span>
                          <span className="text-[10px] font-mono text-white/30">{j.user_id}</span>
                          <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{j.role_id}</span>
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(j.requested_at)}</span>
                        </div>
                        <p className="text-xs text-white/50">{j.reason}</p>
                        <p className="text-[10px] text-white/20 font-mono mt-0.5">Duration: {j.duration_min >= 60 ? `${j.duration_min/60}h` : `${j.duration_min}m`}</p>
                      </div>
                      {j.status === "pending" && (
                        <div className="flex gap-1 shrink-0">
                          <button onClick={() => approveJit(j.request_id, "approved")}
                            className="text-[9px] font-mono border border-emerald-500/30 text-emerald-400 px-2 py-1 rounded hover:bg-emerald-500/10 transition-all">
                            approve
                          </button>
                          <button onClick={() => approveJit(j.request_id, "denied")}
                            className="text-[9px] font-mono border border-red-500/30 text-red-400 px-2 py-1 rounded hover:bg-red-500/10 transition-all">
                            deny
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  {jitReqs.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No JIT requests yet.</div>}
                </div>
              </div>
            )}

            {/* PAM */}
            {tab === "pam" && (
              <div>
                <p className="text-sm text-white/40 mb-4">ACMB · Privileged Access Manager — {stats?.active_pam_sessions ?? 0} active</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Start PAM Session</p>
                    <input type="text" value={pamForm.user_id} onChange={e => setPamForm(p => ({ ...p, user_id: e.target.value }))}
                      placeholder="User ID" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400" />
                    <select value={pamForm.role_id} onChange={e => setPamForm(p => ({ ...p, role_id: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select privileged role…</option>
                      {roles.filter(r => r.is_privileged).map(r => <option key={r.role_id} value={r.role_id}>{r.name}</option>)}
                    </select>
                    <input type="text" value={pamForm.target_system} onChange={e => setPamForm(p => ({ ...p, target_system: e.target.value }))}
                      placeholder="Target system (optional)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={pamForm.reason} onChange={e => setPamForm(p => ({ ...p, reason: e.target.value }))}
                      placeholder="Reason" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <button onClick={startPam} disabled={!pamForm.user_id || !pamForm.role_id}
                      className="w-full py-2 bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/25 transition-all disabled:opacity-50">
                      Start PAM Session (ACMB)
                    </button>
                    {pamResult && <p className="text-xs text-emerald-400 font-mono">{pamResult}</p>}
                  </div>
                </div>
                <div className="space-y-2">
                  {pamSessions.map(s => (
                    <div key={s.session_id} className={`border rounded-xl p-4 flex items-start gap-3 ${s.is_active ? "border-red-500/20" : "border-white/8"}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${s.is_active ? "text-red-400 border-red-500/30" : "text-white/25 border-white/10"}`}>
                            {s.is_active ? "ACTIVE" : "ENDED"}
                          </span>
                          <span className="text-[10px] font-mono text-white/30">{s.user_id}</span>
                          <span className="text-[9px] text-white/20 font-mono">{s.role_name}</span>
                          {s.target_system && <span className="text-[9px] text-white/20 border border-white/8 px-1 py-0.5 rounded font-mono">{s.target_system}</span>}
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(s.started_at)}</span>
                        </div>
                        {s.duration_min && <p className="text-[10px] text-white/20 font-mono">Duration: {s.duration_min}m</p>}
                      </div>
                      {s.is_active && (
                        <button onClick={() => endPam(s.session_id)}
                          className="text-[9px] font-mono border border-white/10 text-white/25 px-2 py-1 rounded hover:text-white/40 hover:border-white/20 transition-all shrink-0">
                          end
                        </button>
                      )}
                    </div>
                  ))}
                  {pamSessions.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No PAM sessions logged yet.</div>}
                </div>
              </div>
            )}

            {/* Governance */}
            {tab === "governance" && governance && (
              <div className="space-y-4">
                <p className="text-sm text-white/40">ACMI · Identity Governance Report</p>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className={`border rounded-xl p-5 ${
                    governance.posture === "compliant" ? "border-emerald-500/20" :
                    governance.posture === "partial" ? "border-amber-500/20" : "border-red-500/20"
                  }`}>
                    <p className="text-[10px] font-mono text-white/20 mb-2">IAM Posture</p>
                    <p className={`text-2xl font-bold capitalize ${
                      governance.posture === "compliant" ? "text-emerald-400" :
                      governance.posture === "partial" ? "text-amber-400" : "text-red-400"
                    }`}>{governance.posture}</p>
                    <p className="text-[9px] font-mono text-white/15 mt-3 break-all">{governance.receipt_crta?.slice(0,24)}…</p>
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-2">Account Inventory</p>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between"><span className="text-white/40">Total accounts</span><span className="font-mono text-white/50">{governance.accounts.total}</span></div>
                      <div className="flex justify-between"><span className="text-orange-400/60">Orphaned</span><span className="font-mono text-white/50">{governance.accounts.orphaned}</span></div>
                      <div className="flex justify-between"><span className="text-red-400/60">Privileged, no MFA</span><span className="font-mono text-white/50">{governance.accounts.privileged_without_mfa}</span></div>
                      <div className="flex justify-between"><span className="text-amber-400/60">Pending JIT</span><span className="font-mono text-white/50">{governance.jit.pending}</span></div>
                    </div>
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                    <p className="text-[10px] font-mono text-white/20 mb-2">Open Issues</p>
                    {governance.open_issues?.length > 0 ? (
                      <div className="space-y-1.5">
                        {governance.open_issues.map((issue, i) => (
                          <div key={`issue-${i}`} className="flex items-start gap-1.5">
                            <span className="text-red-400 text-xs mt-0.5">!</span>
                            <p className="text-xs text-white/50">{issue}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-emerald-400">No open issues — IAM posture clean.</p>
                    )}
                  </div>
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                  <p className="text-[10px] font-mono text-white/20 mb-2">Regulatory Alignment</p>
                  <div className="flex flex-wrap gap-2">
                    {["NIST SP 800-53 AC-1–AC-20","CMMC AC.1.001/AC.2.005/AC.3.014","NIST SP 800-207 ZTA Pillar 1","PCI DSS 7.1/8.1","HIPAA §164.312(a)","FedRAMP AC-2/AC-3/AC-6"].map(r => (
                      <span key={r} className="text-[10px] font-mono border border-white/8 text-white/30 px-2 py-0.5 rounded">{r}</span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tools */}
            {tab === "tools" && (
              <div className="grid sm:grid-cols-2 gap-5">
                {/* SoD check */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">ACMF · SoD Conflict Check</p>
                  <p className="text-[10px] text-white/25">Checks user's active roles against known separation-of-duties conflict pairs.</p>
                  <div className="flex gap-2">
                    <input type="text" value={sodUserId} onChange={e => setSodUserId(e.target.value)}
                      placeholder="User ID" className="flex-1 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-violet-400" />
                    <button onClick={checkSod} disabled={!sodUserId}
                      className="px-4 py-2 bg-violet-500/15 border border-violet-500/30 text-violet-400 text-xs font-mono rounded-lg hover:bg-violet-500/25 transition-all disabled:opacity-50">
                      Check SoD
                    </button>
                  </div>
                  {sodResult && (
                    <div className="border border-white/8 rounded-lg p-3 space-y-2">
                      <p className="text-[10px] text-white/25 font-mono">Roles: {sodResult.assigned_roles?.join(", ") || "none"}</p>
                      {sodResult.sod_conflicts?.length > 0 ? (
                        sodResult.sod_conflicts.map(c => (
                          <div key={`${c.role1}-${c.role2}`} className="border border-red-500/20 rounded-lg p-2">
                            <p className="text-[10px] font-mono text-red-400">{c.role1} + {c.role2}</p>
                            <p className="text-[10px] text-white/40">{c.description}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-emerald-400">No SoD conflicts detected ✓</p>
                      )}
                    </div>
                  )}

                  <div className="border-t border-white/8 pt-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">ACMG · Privilege Scorer</p>
                    <div className="flex gap-2">
                      <input type="text" value={privUserId} onChange={e => setPrivUserId(e.target.value)}
                        placeholder="User ID" className="flex-1 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                      <button onClick={scorePrivilege} disabled={!privUserId}
                        className="px-4 py-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                        Score
                      </button>
                    </div>
                    {privResult && (
                      <div className={`mt-2 border rounded-lg p-3 ${privResult.level === "over-privileged" ? "border-red-500/25" : privResult.level === "elevated" ? "border-amber-500/25" : "border-white/8"}`}>
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-xl font-bold font-mono ${privResult.level === "over-privileged" ? "text-red-400" : privResult.level === "elevated" ? "text-amber-400" : "text-emerald-400"}`}>{privResult.privilege_score}</span>
                          <span className={`text-[10px] font-mono capitalize ${privResult.level === "over-privileged" ? "text-red-400" : privResult.level === "elevated" ? "text-amber-400" : "text-emerald-400"}`}>{privResult.level.replace("-"," ")}</span>
                        </div>
                        <p className="text-[10px] text-white/25">{privResult.role_count} roles · {privResult.unique_permissions} unique permissions</p>
                      </div>
                    )}
                  </div>
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">ACMF · SoD Conflict Pairs</p>
                  {[
                    ["admin", "auditor", "Admin + Auditor → self-audit risk"],
                    ["finance", "approver", "Finance + Approver → payment fraud"],
                    ["developer", "prod_deploy", "Developer + Prod Deploy → change control bypass"],
                    ["security", "pentest", "Security Admin + Pentester → scope override"],
                    ["data_entry", "data_approver", "Data Entry + Approver → unauthorized changes"],
                    ["vendor_mgmt", "procurement", "Vendor Mgmt + Procurement → kickback risk"],
                  ].map(([r1, r2, desc]) => (
                    <div key={`${r1}-${r2}`} className="mb-2 border-l border-violet-500/25 pl-3">
                      <p className="text-[10px] font-mono text-violet-400/50">{r1} ↔ {r2}</p>
                      <p className="text-[9px] text-white/25">{desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Invention manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-ACM Invention Manifest · GP-NP-160</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["ACMA","GP-#2535","RBAC Engine — role catalog + user-role assignments with CRTA"],
                  ["ACMB","GP-#2536","Privilege Access Manager (PAM) — privileged session log + time-boxing"],
                  ["ACMC","GP-#2537","JIT Access Request Workflow — approve/deny temp access with TTL"],
                  ["ACMD","GP-#2538","Access Review & Certification — quarterly certification lifecycle"],
                  ["ACME","GP-#2539","Orphaned Account Detector — accounts with no recent activity (90d)"],
                  ["ACMF","GP-#2540","Segregation of Duties (SoD) — conflict pair detection across roles"],
                  ["ACMG","GP-#2541","Least-Privilege Scorer — quantify over-privileged accounts (0–100)"],
                  ["ACMH","GP-#2542","Privileged Account Inventory — catalog all admin/service accounts"],
                  ["ACMI","GP-#2543","Identity Governance Report — CRTA-sealed IAM posture exec brief"],
                  ["ACMJ","GP-#2544","Access Evidence Bundle — CRTA-sealed access audit pack per user"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-violet-400/60 w-10 shrink-0">{id}</span>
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
