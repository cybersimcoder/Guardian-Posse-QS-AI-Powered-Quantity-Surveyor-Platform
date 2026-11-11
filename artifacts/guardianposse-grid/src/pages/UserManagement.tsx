/**
 * UserManagement — admin panel for platform users.
 *
 * Authentication: platform JWT from localStorage (offline, no Clerk).
 * Roles: viewer · operator · admin · superAdmin
 *
 * Features:
 *  - List all users with role, status, last login
 *  - Invite new users → generates a one-time link
 *  - Change user role / deactivate (within privilege ceiling)
 *  - View and revoke pending invites
 *  - Change own password
 */
import { useState, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { Link } from "wouter";
import { API_BASE } from "@/lib/api";
import { AuditLogExportModal } from "@/components/AuditLogExportModal";

// ── Types ─────────────────────────────────────────────────────────────────────
type Role = "viewer" | "operator" | "admin" | "superAdmin";

interface PlatformUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  createdBy: string | null;
}

interface PendingInvite {
  id: string;
  email: string;
  role: Role;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
}

const ROLE_LABELS: Record<Role, string> = {
  superAdmin: "Super Admin",
  admin: "Admin",
  operator: "Operator",
  viewer: "Viewer",
};

const ROLE_COLORS: Record<Role, string> = {
  superAdmin: "text-violet-300 bg-violet-500/15 border-violet-500/40",
  admin:      "text-blue-300  bg-blue-500/15  border-blue-500/40",
  operator:   "text-emerald-300 bg-emerald-500/15 border-emerald-500/40",
  viewer:     "text-muted-foreground bg-muted/20 border-border",
};

function token() { return localStorage.getItem("platform_token") ?? ""; }
function authHeaders() {
  return { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" };
}

function timeSince(iso: string | null): string {
  if (!iso) return "Never";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 2)  return "Just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

// ── Main component ────────────────────────────────────────────────────────────
export default function UserManagement() {
  const [, navigate] = useLocation();
  const [me, setMe] = useState<PlatformUser | null>(null);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Invite modal state
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("operator");
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteResult, setInviteResult] = useState<{ link: string; email: string } | null>(null);

  // Change-password modal state
  const [showPwd, setShowPwd] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdDone, setPwdDone] = useState(false);

  const isAdmin = me?.role === "admin" || me?.role === "superAdmin";
  const isSuperAdmin = me?.role === "superAdmin";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, usersRes] = await Promise.all([
        fetch(`${API_BASE}platform/me`, { headers: { Authorization: `Bearer ${token()}` } }),
        fetch(`${API_BASE}platform/users`, { headers: { Authorization: `Bearer ${token()}` } }),
      ]);

      if (meRes.status === 401 || meRes.status === 403) {
        navigate("/platform-login");
        return;
      }

      const meData = await meRes.json();
      setMe(meData.user);

      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setUsers(usersData.users ?? []);
        setInvites(usersData.pendingInvites ?? []);
      }
    } catch {
      setError("Failed to load user list.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => { load(); }, [load]);

  // ── Invite ────────────────────────────────────────────────────────────────
  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviteLoading(true);
    try {
      const res = await fetch(`${API_BASE}platform/invite`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
      });
      const body = await res.json();
      if (!res.ok) {
        alert(body.message ?? body.error ?? "Invite failed.");
        return;
      }
      const link = `${window.location.origin}${window.location.pathname.replace(/\/[^/]*$/, "")}/accept-invite?token=${body.inviteToken}`;
      setInviteResult({ link, email: body.email });
      setInviteEmail("");
      load();
    } catch {
      alert("Network error — could not create invite.");
    } finally {
      setInviteLoading(false);
    }
  }

  // ── Role / active update ──────────────────────────────────────────────────
  async function updateUser(id: string, patch: { role?: Role; active?: boolean }) {
    await fetch(`${API_BASE}platform/users/${id}`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    load();
  }

  // ── Revoke invite ─────────────────────────────────────────────────────────
  async function revokeInvite(id: string) {
    await fetch(`${API_BASE}platform/invites/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    load();
  }

  // ── Change password ───────────────────────────────────────────────────────
  async function handleChangePwd(e: React.FormEvent) {
    e.preventDefault();
    setPwdError(null);
    if (newPwd !== confirmPwd) { setPwdError("Passwords do not match."); return; }
    if (newPwd.length < 12) { setPwdError("Password must be at least 12 characters."); return; }
    if (!/[A-Z]/.test(newPwd)) { setPwdError("Must include at least one uppercase letter."); return; }
    if (!/[0-9]/.test(newPwd)) { setPwdError("Must include at least one number."); return; }
    setPwdLoading(true);
    try {
      const res = await fetch(`${API_BASE}platform/change-password`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ currentPassword: curPwd, newPassword: newPwd }),
      });
      const body = await res.json();
      if (!res.ok) { setPwdError(body.message ?? body.error ?? "Failed."); return; }
      setPwdDone(true);
      setTimeout(() => { setShowPwd(false); setPwdDone(false); setCurPwd(""); setNewPwd(""); setConfirmPwd(""); }, 2000);
    } catch {
      setPwdError("Network error.");
    } finally {
      setPwdLoading(false);
    }
  }

  function signOut() {
    localStorage.removeItem("platform_token");
    localStorage.removeItem("platform_user");
    navigate("/platform-login");
  }

  // ── Render ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-5 h-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-red-400 text-sm">{error}</div>
    );
  }

  const canInvite = isAdmin;
  const invitableRoles: Role[] = isSuperAdmin
    ? ["viewer", "operator", "admin"]
    : ["viewer", "operator"];

  return (
    <div className="min-h-screen bg-background">
      {/* Top bar */}
      <header className="border-b border-border bg-card px-5 md:px-8 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded border border-primary/60 bg-primary/10 flex items-center justify-center">
            <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
            </svg>
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground">User Management</div>
            <div className="text-[11px] text-muted-foreground font-mono">Hub local accounts</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/local-hub-evidence" data-testid="link-local-hub-evidence" className="text-xs border border-primary/40 px-2.5 py-1.5 text-primary hover:bg-primary/10 transition-colors">
            Hub Evidence
          </Link>
          <div className="hidden md:flex flex-col items-end">
            <span className="text-xs text-foreground">{me?.name}</span>
            <span className={`text-[10px] font-mono border px-1.5 py-0.5 rounded ${ROLE_COLORS[me?.role ?? "viewer"]}`}>
              {ROLE_LABELS[me?.role ?? "viewer"]}
            </span>
          </div>
          <button
            onClick={() => setExportOpen(true)}
            className="text-xs border border-indigo-500/40 px-2.5 py-1.5 rounded hover:border-indigo-500/70 hover:bg-indigo-500/10 text-indigo-400 transition-colors"
          >
            ↓ Export Logs
          </button>
          <button
            onClick={() => setShowPwd(true)}
            className="text-xs border border-border px-2.5 py-1.5 rounded hover:border-primary/50 hover:bg-primary/5 text-muted-foreground transition-colors"
          >
            Change Password
          </button>
          <button
            onClick={signOut}
            className="text-xs border border-red-500/40 px-2.5 py-1.5 rounded hover:bg-red-500/10 text-red-400 transition-colors"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-5 md:px-8 py-8 space-y-8">

        {/* Invite section */}
        {canInvite && (
          <section className="border border-border bg-card rounded-lg overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">Invite New User</h2>
              <button
                onClick={() => { setShowInvite(v => !v); setInviteResult(null); }}
                className="text-xs text-primary hover:text-primary/80"
              >
                {showInvite ? "Cancel" : "+ New Invite"}
              </button>
            </div>
            {showInvite && (
              <div className="px-5 py-4">
                {inviteResult ? (
                  <div className="space-y-3">
                    <p className="text-sm text-emerald-300">
                      ✓ Invite created for <strong>{inviteResult.email}</strong>. Share this link — it expires in 7 days and can only be used once:
                    </p>
                    <div className="flex gap-2">
                      <input
                        readOnly
                        value={inviteResult.link}
                        className="flex-1 bg-background border border-border rounded px-3 py-2 text-xs font-mono text-foreground"
                        onFocus={e => e.target.select()}
                      />
                      <button
                        onClick={() => navigator.clipboard.writeText(inviteResult.link)}
                        className="text-xs border border-border px-3 py-2 rounded hover:border-primary/50 hover:bg-primary/5 text-muted-foreground transition-colors whitespace-nowrap"
                      >
                        Copy
                      </button>
                    </div>
                    <button onClick={() => { setInviteResult(null); setShowInvite(false); }} className="text-xs text-muted-foreground hover:text-foreground">Done</button>
                  </div>
                ) : (
                  <form onSubmit={handleInvite} className="flex flex-wrap gap-3 items-end">
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-xs text-muted-foreground mb-1">Email</label>
                      <input
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={e => setInviteEmail(e.target.value)}
                        placeholder="newuser@yourorg.com"
                        className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-muted-foreground mb-1">Role</label>
                      <select
                        value={inviteRole}
                        onChange={e => setInviteRole(e.target.value as Role)}
                        className="bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary"
                      >
                        {invitableRoles.map(r => (
                          <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={inviteLoading}
                      className="py-2 px-4 bg-primary text-primary-foreground text-sm font-semibold rounded hover:bg-primary/90 disabled:opacity-60"
                    >
                      {inviteLoading ? "Creating…" : "Generate Invite Link"}
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>
        )}

        {/* User list */}
        <section className="border border-border bg-card rounded-lg overflow-hidden">
          <div className="border-b border-border px-5 py-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Team Members</h2>
            <span className="text-xs text-muted-foreground font-mono">{users.length} account{users.length !== 1 ? "s" : ""}</span>
          </div>
          <div className="divide-y divide-border">
            {users.map(u => (
              <div key={u.id} className={`px-5 py-4 flex flex-wrap gap-3 items-center justify-between ${!u.active ? "opacity-50" : ""}`}>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center text-primary font-semibold text-sm shrink-0">
                    {u.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-foreground truncate">
                      {u.name} {u.id === me?.id && <span className="text-[10px] text-muted-foreground">(you)</span>}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">{u.email}</div>
                    <div className="text-[11px] text-muted-foreground/70 mt-0.5">
                      Last login: {timeSince(u.lastLoginAt)}
                      {u.createdBy && ` · Added by ${u.createdBy}`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Role badge / selector */}
                  {isAdmin && u.id !== me?.id && !(u.role === "superAdmin" && !isSuperAdmin) ? (
                    <select
                      value={u.role}
                      onChange={e => updateUser(u.id, { role: e.target.value as Role })}
                      className={`text-xs border rounded px-2 py-1 font-mono bg-background focus:outline-none ${ROLE_COLORS[u.role]}`}
                    >
                      {(isSuperAdmin ? ["viewer","operator","admin","superAdmin"] as Role[] : ["viewer","operator","admin"] as Role[]).map(r => (
                        <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                      ))}
                    </select>
                  ) : (
                    <span className={`text-[11px] font-mono border px-2 py-0.5 rounded ${ROLE_COLORS[u.role]}`}>
                      {ROLE_LABELS[u.role]}
                    </span>
                  )}

                  {/* Active toggle */}
                  {isAdmin && u.id !== me?.id && !(u.role === "superAdmin" && !isSuperAdmin) && (
                    <button
                      onClick={() => updateUser(u.id, { active: !u.active })}
                      className={`text-xs px-2.5 py-1 border rounded transition-colors ${
                        u.active
                          ? "border-red-500/40 text-red-400 hover:bg-red-500/10"
                          : "border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10"
                      }`}
                    >
                      {u.active ? "Deactivate" : "Reactivate"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Pending invites */}
        {invites.length > 0 && (
          <section className="border border-border bg-card rounded-lg overflow-hidden">
            <div className="border-b border-border px-5 py-3">
              <h2 className="text-sm font-semibold text-foreground">Pending Invites</h2>
            </div>
            <div className="divide-y divide-border">
              {invites.map(inv => (
                <div key={inv.id} className="px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="text-sm text-foreground">{inv.email}</div>
                    <div className="text-xs text-muted-foreground">
                      Role: {ROLE_LABELS[inv.role]} · Expires {new Date(inv.expiresAt).toLocaleDateString()} · Invited by {inv.createdBy}
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      onClick={() => revokeInvite(inv.id)}
                      className="text-xs border border-red-500/40 text-red-400 px-2.5 py-1 rounded hover:bg-red-500/10 transition-colors"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Role reference */}
        <section className="border border-border bg-card rounded-lg overflow-hidden">
          <div className="border-b border-border px-5 py-3">
            <h2 className="text-sm font-semibold text-foreground">Role Reference</h2>
          </div>
          <div className="px-5 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {([
              ["viewer",     "Read-only: dashboards, evidence packages, reports."],
              ["operator",   "Run compliance checks, submit evidence, view all data."],
              ["admin",      "All operator permissions + invite/deactivate users, manage roles (up to operator)."],
              ["superAdmin", "Full control: all admin permissions + manage other admins. First account is always superAdmin."],
            ] as const).map(([role, desc]) => (
              <div key={role} className="flex gap-2">
                <span className={`shrink-0 mt-0.5 text-[10px] font-mono border px-1.5 py-0.5 rounded h-fit ${ROLE_COLORS[role]}`}>
                  {ROLE_LABELS[role]}
                </span>
                <span className="text-muted-foreground leading-relaxed">{desc}</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <AuditLogExportModal open={exportOpen} onClose={() => setExportOpen(false)} />

      {/* Change Password Modal */}
      {showPwd && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50 px-4">
          <div className="w-full max-w-sm border border-border bg-card rounded-lg p-6 space-y-4">
            <h3 className="text-sm font-semibold text-foreground">Change Password</h3>
            <form onSubmit={handleChangePwd} className="space-y-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Current Password</label>
                <input type="password" value={curPwd} onChange={e => setCurPwd(e.target.value)} required className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">New Password</label>
                <input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} required placeholder="Min 12 · 1 uppercase · 1 number" className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Confirm New Password</label>
                <input type="password" value={confirmPwd} onChange={e => setConfirmPwd(e.target.value)} required className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary" />
              </div>
              {pwdError && <p className="text-xs text-red-400">{pwdError}</p>}
              {pwdDone  && <p className="text-xs text-emerald-400">Password changed successfully.</p>}
              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => setShowPwd(false)} className="flex-1 text-xs border border-border py-2 rounded hover:bg-muted/20 text-muted-foreground">Cancel</button>
                <button type="submit" disabled={pwdLoading || pwdDone} className="flex-1 text-xs bg-primary text-primary-foreground py-2 rounded hover:bg-primary/90 disabled:opacity-60 font-semibold">
                  {pwdDone ? "Done ✓" : pwdLoading ? "Saving…" : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
