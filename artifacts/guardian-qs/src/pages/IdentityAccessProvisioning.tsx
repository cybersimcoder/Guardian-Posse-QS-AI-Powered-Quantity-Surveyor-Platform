/**
 * FAM-IAP — Identity & Access Provisioning Dashboard
 * GP-#2645–#2654 · GP-NP-171
 *
 * 15-role catalog, access requests, JIT grants,
 * orphaned-account scan, recertification, PAM vault,
 * lifecycle transitions, access audit trail.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface UserRow { user_id: string; display_name: string; email: string | null; department: string | null; lifecycle_status: string; active_roles: number; created_at: string; }
interface RoleRow { id: string; name: string; category: string; privileged: boolean; permissions: string[]; }
interface RequestRow { request_id: string; user_id: string; role_id: string; status: string; is_jit: boolean; created_at: string; }
interface PamRow { vault_id: string; account_name: string; system: string; account_type: string; status: string; rotation_due: boolean; checkout_count: number; }
interface Stats { active_users: number; inactive_users: number; pending_access_requests: number; active_jit_grants: number; pam_accounts: number; pam_rotation_due: number; role_catalog_size: number; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
const STATUS_STYLE: Record<string, string> = {
  active: "text-emerald-400 border-emerald-500/25", pending: "text-amber-400 border-amber-500/20",
  inactive: "text-white/25 border-white/10", offboarded: "text-red-400/50 border-red-500/15",
  suspended: "text-orange-400 border-orange-500/20",
};
const ACCT_STYLE: Record<string, string> = {
  "break-glass": "text-red-400 border-red-500/35", root: "text-red-400 border-red-500/25",
  admin: "text-orange-400 border-orange-500/25", service: "text-sky-400 border-sky-500/20",
  shared: "text-amber-400 border-amber-500/20",
};

export default function IdentityAccessProvisioning() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [pam, setPam] = useState<PamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"users"|"roles"|"requests"|"jit"|"pam">("users");

  // User form
  const [userForm, setUserForm] = useState({ display_name: "", email: "", department: "", title: "" });
  const [userResult, setUserResult] = useState<string | null>(null);

  // Request form
  const [reqForm, setReqForm] = useState({ user_id: "", role_id: "", justification: "", requested_by: "" });
  const [reqResult, setReqResult] = useState<string | null>(null);

  // JIT form
  const [jitForm, setJitForm] = useState({ user_id: "", role_id: "", resource: "", justification: "", duration_hours: 4 });
  const [jitResult, setJitResult] = useState<string | null>(null);

  // PAM form
  const [pamForm, setPamForm] = useState({ account_name: "", system: "", account_type: "service", rotation_days: 90 });
  const [pamResult, setPamResult] = useState<string | null>(null);

  // Lifecycle form
  const [lcForm, setLcForm] = useState({ user_id: "", event_type: "transfer", from_department: "", to_department: "" });
  const [lcResult, setLcResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, ud, rd, rqd, pd] = await Promise.all([
        fetch(`${BASE}/iap/stats`).then(r => r.json()),
        fetch(`${BASE}/iap/users?limit=20`).then(r => r.json()),
        fetch(`${BASE}/iap/roles`).then(r => r.json()),
        fetch(`${BASE}/iap/requests?status=pending`).then(r => r.json()),
        fetch(`${BASE}/iap/pam`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setUsers((ud.users ?? []) as UserRow[]);
      setRoles((rd.roles ?? []) as RoleRow[]);
      setRequests((rqd.requests ?? []) as RequestRow[]);
      setPam((pd.accounts ?? []) as PamRow[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addUser() {
    if (!userForm.display_name) return;
    const r = await fetch(`${BASE}/iap/users`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userForm),
    }).then(d => d.json()) as { user_id?: string };
    setUserResult(`User: ${r.user_id}`);
    await load();
  }

  async function submitRequest() {
    if (!reqForm.user_id || !reqForm.role_id) return;
    const r = await fetch(`${BASE}/iap/requests`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reqForm),
    }).then(d => d.json()) as { request_id?: string };
    setReqResult(`Request: ${r.request_id}`);
    await load();
  }

  async function approveRequest(id: string) {
    await fetch(`${BASE}/iap/requests/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "approved", approver: "admin" }),
    });
    await load();
  }

  async function grantJit() {
    if (!jitForm.user_id || !jitForm.role_id) return;
    const r = await fetch(`${BASE}/iap/jit`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(jitForm),
    }).then(d => d.json()) as { jit_grant_id?: string; expires_at?: string };
    setJitResult(`JIT: ${r.jit_grant_id} · Expires: ${fmt(r.expires_at ?? null)}`);
    await load();
  }

  async function addPam() {
    if (!pamForm.account_name || !pamForm.system) return;
    const r = await fetch(`${BASE}/iap/pam`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pamForm),
    }).then(d => d.json()) as { vault_id?: string };
    setPamResult(`Vault: ${r.vault_id}`);
    await load();
  }

  async function lifecycle() {
    if (!lcForm.user_id || !lcForm.event_type) return;
    const r = await fetch(`${BASE}/iap/lifecycle`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(lcForm),
    }).then(d => d.json()) as { event_id?: string };
    setLcResult(`Event: ${r.event_id}`);
    await load();
  }

  const TABS = ["users","roles","requests","jit","pam"] as const;
  const LIFECYCLE_TYPES = ["onboard","transfer","leave_of_absence","offboard","reactivate","suspend"] as const;
  const ACCT_TYPES = ["service","admin","root","break-glass","shared"] as const;

  return (
    <>
      <SiteMeta title="Identity & Access Provisioning · GP" description="FAM-IAP — 15-role catalog, JIT access, orphaned accounts, recertification, PAM vault, lifecycle. NIST AC-2/IA-2, CMMC, ISO 27001." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-IAP · GP-#2645–#2654 · GP-NP-171</p>
          <h1 className="text-2xl font-bold">Identity & Access Provisioning</h1>
          <p className="text-white/40 text-sm mt-1">15-role catalog · Access requests · JIT grants · Orphaned-account scan · Recertification · PAM vault · Lifecycle transitions · NIST SP 800-53 AC-2/IA-2 · CMMC AC.1.001/IA.3.083 · Zero Trust DoD ZTM v2.0</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-cyan-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading identity posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-8">
                {[
                  { label: "Active Users",    value: stats.active_users,              color: "text-emerald-400" },
                  { label: "Inactive Users",  value: stats.inactive_users,            color: stats.inactive_users > 0 ? "text-amber-400" : "text-white/20" },
                  { label: "Pending Requests",value: stats.pending_access_requests,   color: stats.pending_access_requests > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Active JIT",      value: stats.active_jit_grants,         color: stats.active_jit_grants > 0 ? "text-orange-400" : "text-white/20" },
                  { label: "PAM Accounts",    value: stats.pam_accounts,              color: "text-white/30" },
                  { label: "Rotation Due",    value: stats.pam_rotation_due,          color: stats.pam_rotation_due > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Role Catalog",    value: stats.role_catalog_size,         color: "text-cyan-400" },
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
                    tab === t ? "border-cyan-400 text-cyan-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Users */}
            {tab === "users" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPA · Identity Provisioning — {users.length} users</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Provision User (IAPA)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={userForm.display_name} onChange={e => setUserForm(p => ({ ...p, display_name: e.target.value }))}
                      placeholder="Display name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <input type="text" value={userForm.email} onChange={e => setUserForm(p => ({ ...p, email: e.target.value }))}
                      placeholder="Email" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={userForm.department} onChange={e => setUserForm(p => ({ ...p, department: e.target.value }))}
                      placeholder="Department" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={userForm.title} onChange={e => setUserForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Title" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={addUser} disabled={!userForm.display_name}
                      className="py-2 px-5 bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/25 transition-all disabled:opacity-50">
                      Provision (IAPA) — NIST AC-2
                    </button>
                    {userResult && <p className="text-xs text-emerald-400 font-mono">{userResult}</p>}
                  </div>
                  <div className="flex items-center gap-3 pt-2 border-t border-white/5">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">IAPH · Lifecycle Transition</p>
                    <input type="text" value={lcForm.user_id} onChange={e => setLcForm(p => ({ ...p, user_id: e.target.value }))}
                      placeholder="User ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none w-32" />
                    <select value={lcForm.event_type} onChange={e => setLcForm(p => ({ ...p, event_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {LIFECYCLE_TYPES.map(t => <option key={t} value={t}>{t.replace("_"," ")}</option>)}
                    </select>
                    <button onClick={lifecycle} disabled={!lcForm.user_id}
                      className="py-2 px-3 bg-white/5 border border-white/10 text-white/30 text-xs font-mono rounded-lg hover:text-white/50 transition-all disabled:opacity-50">
                      Apply
                    </button>
                    {lcResult && <p className="text-xs text-emerald-400 font-mono">{lcResult}</p>}
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {users.map(u => (
                    <div key={u.user_id} className="border border-white/8 rounded-xl p-3">
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${STATUS_STYLE[u.lifecycle_status] ?? "text-white/20 border-white/8"}`}>{u.lifecycle_status}</span>
                        <span className="text-[9px] font-mono text-white/20">{u.active_roles} role{Number(u.active_roles) !== 1 ? "s" : ""}</span>
                        <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(u.created_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{u.display_name}</p>
                      <p className="text-[9px] text-white/20 font-mono">{u.email ?? "—"} · {u.department ?? "—"}</p>
                    </div>
                  ))}
                  {users.length === 0 && <div className="col-span-full text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No users provisioned yet.</div>}
                </div>
              </div>
            )}

            {/* Roles */}
            {tab === "roles" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPB · Role Catalog — {roles.length} roles ({roles.filter(r => r.privileged).length} privileged)</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {roles.map(r => (
                    <div key={r.id} className={`border rounded-xl p-4 ${r.privileged ? "border-orange-500/25" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{r.id}</span>
                        {r.privileged && <span className="text-[9px] font-mono text-orange-400 border border-orange-500/25 px-1 py-0.5 rounded">PRIVILEGED</span>}
                        <span className="text-[9px] font-mono text-white/20 ml-auto">{r.category}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60 mb-1">{r.name}</p>
                      <div className="flex flex-wrap gap-0.5">
                        {r.permissions.slice(0, 3).map(p => (
                          <span key={p} className="text-[8px] font-mono text-white/15 border border-white/5 px-1 py-0.5 rounded">{p}</span>
                        ))}
                        {r.permissions.length > 3 && <span className="text-[8px] font-mono text-white/10">+{r.permissions.length - 3}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Requests */}
            {tab === "requests" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPC · Access Request Queue — {requests.length} pending</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Submit Request</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={reqForm.user_id} onChange={e => setReqForm(p => ({ ...p, user_id: e.target.value }))}
                      placeholder="User ID (USR-…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <input type="text" value={reqForm.role_id} onChange={e => setReqForm(p => ({ ...p, role_id: e.target.value }))}
                      placeholder="Role ID (ROLE-001…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={reqForm.requested_by} onChange={e => setReqForm(p => ({ ...p, requested_by: e.target.value }))}
                      placeholder="Requested by" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <textarea value={reqForm.justification} onChange={e => setReqForm(p => ({ ...p, justification: e.target.value }))} rows={2}
                      placeholder="Business justification" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={submitRequest} disabled={!reqForm.user_id || !reqForm.role_id}
                    className="py-2 px-5 bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/25 transition-all disabled:opacity-50">
                    Submit Request (IAPC)
                  </button>
                  {reqResult && <p className="text-xs text-emerald-400 font-mono">{reqResult}</p>}
                </div>
                <div className="space-y-2">
                  {requests.map(r => (
                    <div key={r.request_id} className="border border-amber-500/20 rounded-xl p-4 flex items-start gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[9px] font-mono text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded">{r.status}</span>
                          {r.is_jit && <span className="text-[9px] font-mono text-orange-400/60">JIT</span>}
                          <span className="text-[9px] text-white/15 ml-auto font-mono">{fmt(r.created_at)}</span>
                        </div>
                        <p className="text-[10px] text-white/40 font-mono">{r.user_id} → {r.role_id}</p>
                      </div>
                      <button onClick={() => approveRequest(r.request_id)}
                        className="text-[9px] font-mono border border-emerald-500/20 text-emerald-400/60 px-2 py-1 rounded hover:bg-emerald-500/10 transition-all shrink-0">
                        approve
                      </button>
                    </div>
                  ))}
                  {requests.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No pending requests.</div>}
                </div>
              </div>
            )}

            {/* JIT */}
            {tab === "jit" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPD · JIT Access Grant Engine — Time-bound privileged access</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Grant JIT Access</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={jitForm.user_id} onChange={e => setJitForm(p => ({ ...p, user_id: e.target.value }))}
                      placeholder="User ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <input type="text" value={jitForm.role_id} onChange={e => setJitForm(p => ({ ...p, role_id: e.target.value }))}
                      placeholder="Role ID (ROLE-015 for break-glass…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={jitForm.resource} onChange={e => setJitForm(p => ({ ...p, resource: e.target.value }))}
                      placeholder="Resource (optional)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <div>
                      <p className="text-[9px] font-mono text-white/20 mb-0.5">Duration (hours)</p>
                      <div className="flex items-center gap-3">
                        <input type="range" min={1} max={24} value={jitForm.duration_hours} onChange={e => setJitForm(p => ({ ...p, duration_hours: Number(e.target.value) }))}
                          className="flex-1 accent-cyan-400 h-1" />
                        <span className="text-xs font-bold font-mono text-cyan-400 w-6 text-right">{jitForm.duration_hours}h</span>
                      </div>
                    </div>
                    <textarea value={jitForm.justification} onChange={e => setJitForm(p => ({ ...p, justification: e.target.value }))} rows={2}
                      placeholder="Justification" className="col-span-2 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  </div>
                  <button onClick={grantJit} disabled={!jitForm.user_id || !jitForm.role_id}
                    className="py-2 px-5 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-mono rounded-lg hover:bg-orange-500/25 transition-all disabled:opacity-50">
                    Grant JIT (IAPD) — Zero Trust DoD ZTM v2.0 Pillar 1
                  </button>
                  {jitResult && <p className="text-xs text-emerald-400 font-mono">{jitResult}</p>}
                  <div className="border border-white/5 rounded-lg p-3 mt-2">
                    <p className="text-[9px] font-mono text-white/20">JIT access auto-expires after the selected duration. All grants are CRTA-sealed and logged to the access audit trail (IAPI). Use ROLE-015 (Emergency Break-Glass) for critical incidents.</p>
                  </div>
                </div>
              </div>
            )}

            {/* PAM */}
            {tab === "pam" && (
              <div>
                <p className="text-sm text-white/40 mb-4">IAPG · Privileged Account Vault — {pam.length} accounts</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Privileged Account</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={pamForm.account_name} onChange={e => setPamForm(p => ({ ...p, account_name: e.target.value }))}
                      placeholder="Account name (svc-deploy, root…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-400" />
                    <input type="text" value={pamForm.system} onChange={e => setPamForm(p => ({ ...p, system: e.target.value }))}
                      placeholder="System (prod-db-01, AD, AWS…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={pamForm.account_type} onChange={e => setPamForm(p => ({ ...p, account_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ACCT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <div>
                      <p className="text-[9px] font-mono text-white/20 mb-0.5">Rotation cycle (days)</p>
                      <input type="number" min={30} max={365} value={pamForm.rotation_days} onChange={e => setPamForm(p => ({ ...p, rotation_days: Number(e.target.value) }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    </div>
                  </div>
                  <button onClick={addPam} disabled={!pamForm.account_name || !pamForm.system}
                    className="py-2 px-5 bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 text-xs font-mono rounded-lg hover:bg-cyan-500/25 transition-all disabled:opacity-50">
                    Register (IAPG) — CMMC AC.2.006
                  </button>
                  {pamResult && <p className="text-xs text-emerald-400 font-mono">{pamResult}</p>}
                </div>
                <div className="space-y-2">
                  {pam.map(p => (
                    <div key={p.vault_id} className={`border rounded-xl p-4 ${p.rotation_due ? "border-red-500/25" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${ACCT_STYLE[p.account_type] ?? "text-white/20 border-white/8"}`}>{p.account_type}</span>
                        <span className={`text-[9px] font-mono border px-1 py-0.5 rounded ${p.status === "available" ? "text-emerald-400 border-emerald-500/20" : "text-amber-400 border-amber-500/20"}`}>{p.status}</span>
                        {p.rotation_due && <span className="text-[9px] font-mono text-red-400 border border-red-500/25 px-1 py-0.5 rounded">ROTATION DUE</span>}
                        <span className="text-[9px] text-white/15 ml-auto font-mono">{p.checkout_count} checkouts</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{p.account_name}</p>
                      <p className="text-[9px] text-white/20 font-mono">{p.system} · {p.vault_id}</p>
                    </div>
                  ))}
                  {pam.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No PAM accounts registered.</div>}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-IAP Invention Manifest · GP-NP-171</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["IAPA","GP-#2645","Provisioning Workflow Engine — user onboard + audit trail NIST AC-2"],
                  ["IAPB","GP-#2646","Role Catalog Manager — 15 seeded roles (5 privileged) with permission lists"],
                  ["IAPC","GP-#2647","Access Request Queue — self-service + manager-approval workflow"],
                  ["IAPD","GP-#2648","JIT Access Grant Engine — time-bound (1–24h) privileged access (Zero Trust)"],
                  ["IAPE","GP-#2649","Orphaned Account Detector — 90-day inactivity scanner NIST AC-2 b"],
                  ["IAPF","GP-#2650","Access Recertification Tracker — quarterly campaign + certify/revoke"],
                  ["IAPG","GP-#2651","Privileged Account Vault — PAM register + checkout log CMMC AC.2.006"],
                  ["IAPH","GP-#2652","User Lifecycle Transitions — onboard/transfer/leave/offboard/reactivate/suspend"],
                  ["IAPI","GP-#2653","Access Audit Trail — per-user action log (login/grant/revoke/checkout)"],
                  ["IAPJ","GP-#2654","Identity Evidence Bundle — CRTA-sealed full IAM compliance pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-cyan-400/60 w-10 shrink-0">{id}</span>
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
