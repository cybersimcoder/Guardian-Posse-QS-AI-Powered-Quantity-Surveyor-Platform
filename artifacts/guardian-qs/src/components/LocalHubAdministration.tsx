import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { canSeeCommandMenu } from "@/lib/command-menu-access";

type LocalRole = "viewer" | "operator" | "admin" | "superAdmin";
type LocalAccount = { id: string; name: string; email: string; role: string; active: boolean };
type PendingInvite = {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  createdBy?: string | null;
  createdAt?: string;
};
type LocalDirectory = { users: LocalAccount[]; pendingInvites: PendingInvite[] };
type InviteResult = { token: string; email: string; role: string; expiresAt?: string };

const ROLE_OPTIONS: ReadonlyArray<{ value: LocalRole; label: string }> = [
  { value: "viewer", label: "Viewer" },
  { value: "operator", label: "Operator" },
  { value: "admin", label: "Administrator" },
  { value: "superAdmin", label: "Super administrator" },
];

function roleLabel(role: string): string {
  return ROLE_OPTIONS.find(opt => opt.value === role)?.label ?? role;
}

function formatAccountUpdateError(
  data: { error?: unknown; message?: unknown } | null,
  status: number,
): string {
  if (typeof data?.message === "string" && data.message.trim()) return data.message;
  const code = typeof data?.error === "string" ? data.error : null;
  switch (code) {
    case "cannot_modify_super_admin":
      return "Only a super administrator can modify a super administrator account.";
    case "cannot_deactivate_self":
      return "You cannot deactivate your own administrator account.";
    case "cannot_assign_higher_role":
      return "You cannot assign a role higher than your own administrator level.";
    case "user_not_found":
      return "That local account no longer exists. Refresh the list and try again.";
    case "admin_required":
      return "Administrator access is required to update local accounts.";
    default:
      return code ?? `Could not update local account (HTTP ${status}).`;
  }
}

function formatExpiry(expiresAt: string): string {
  const parsed = new Date(expiresAt);
  return Number.isNaN(parsed.getTime()) ? expiresAt : parsed.toLocaleString();
}

/** Local platform accounts only: never queries the hosted leads/session dashboard. */
export function LocalHubAdministration() {
  const auth = useAuth();
  const allowed = canSeeCommandMenu(auth, true);
  const callerRole = auth.localHub?.user?.role;
  const callerIsSuperAdmin = callerRole === "superAdmin";
  const callerId = auth.localHub?.user?.id ?? auth.userId;
  const callerEmail = (auth.localHub?.user?.email ?? auth.userEmail ?? "").toLowerCase();
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"viewer" | "operator" | "admin">("operator");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteResult, setInviteResult] = useState<InviteResult | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revokeNotice, setRevokeNotice] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);
  const users = useQuery<LocalDirectory>({
    queryKey: ["local-hub-administration", auth.userId],
    enabled: allowed, staleTime: 0, refetchOnWindowFocus: true, retry: false,
    queryFn: async () => {
      const token = await auth.getApiToken?.();
      if (!token) throw new Error("Local administrator session is unavailable. Reopen the enrolled native owner launcher.");
      const response = await fetch(`${getApiBase()}/api/platform/users`, {
        credentials: "omit", headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) throw new Error(`Local account readback was refused (${response.status}). Reverify your local owner access.`);
      const data = await response.json();
      if (!Array.isArray(data?.users) || !data.users.every((u: LocalAccount) =>
        typeof u?.id === "string" && typeof u.name === "string" && typeof u.email === "string" &&
        typeof u.role === "string" && typeof u.active === "boolean"))
        throw new Error("The local Hub returned an invalid account list.");
      const rawInvites = data.pendingInvites ?? [];
      if (!Array.isArray(rawInvites) || !rawInvites.every((inv: PendingInvite) =>
        typeof inv?.id === "string" && typeof inv.email === "string" &&
        typeof inv.role === "string" && typeof inv.expiresAt === "string"))
        throw new Error("The local Hub returned an invalid pending invitation list.");
      return { users: data.users, pendingInvites: rawInvites };
    },
  });
  if (!allowed) return <main className="p-8" role="alert">
    <h1 className="text-2xl font-semibold">Local administrator access required</h1>
    <p>Open the enrolled native Mac owner launcher to restore administrator access.
      Ordinary installation-operator access does not grant administration.</p>
    <Link href="/local-account" className="underline">Check local account</Link>
    <button className="ml-4 underline" onClick={() => void auth.localHub?.refresh()}>Recheck owner session</button>
  </main>;
  async function createInvite(event: FormEvent) {
    event.preventDefault();
    if (inviting) return;
    setInviting(true);
    setInviteError(null);
    setInviteResult(null);
    setCopiedToken(false);
    try {
      const token = await auth.getApiToken?.();
      if (!token) throw new Error("Local administrator session is unavailable.");
      const response = await fetch(`${getApiBase()}/api/platform/invite`, {
        method: "POST",
        credentials: "omit",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
        signal: AbortSignal.timeout(12_000),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.inviteToken !== "string") {
        const reason = typeof data?.error === "string" ? data.error
          : typeof data?.message === "string" ? data.message
          : `Local invite failed (HTTP ${response.status}).`;
        throw new Error(reason);
      }
      setInviteResult({ token: data.inviteToken, email: inviteEmail.trim(), role: inviteRole, expiresAt: data.expiresAt });
      setInviteEmail("");
      void users.refetch();
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : "Could not create local invitation.");
    } finally {
      setInviting(false);
    }
  }

  async function revokeInvite(invite: PendingInvite) {
    if (revokingInviteId) return;
    setRevokingInviteId(invite.id);
    setRevokeError(null);
    setRevokeNotice(null);
    try {
      const token = await auth.getApiToken?.();
      if (!token) throw new Error("Local administrator session is unavailable.");
      const response = await fetch(`${getApiBase()}/api/platform/invites/${encodeURIComponent(invite.id)}`, {
        method: "DELETE",
        credentials: "omit",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(12_000),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.ok === false) {
        const reason = typeof data?.error === "string" ? data.error
          : typeof data?.message === "string" ? data.message
          : `Could not revoke local invitation (HTTP ${response.status}).`;
        throw new Error(reason);
      }
      if (inviteResult?.email.toLowerCase() === invite.email.toLowerCase()) {
        setInviteResult(null);
        setCopiedToken(false);
      }
      setRevokeNotice(`Revoked pending invitation for ${invite.email}. Its token can no longer be redeemed.`);
      await users.refetch();
    } catch (err) {
      setRevokeError(err instanceof Error ? err.message : "Could not revoke local invitation.");
    } finally {
      setRevokingInviteId(null);
    }
  }

  async function updateAccount(user: LocalAccount, patch: { role?: LocalRole; active?: boolean }) {
    if (updatingUserId) return;
    if (patch.role === user.role && patch.active === undefined) return;
    if (patch.active === user.active && patch.role === undefined) return;

    const isSelf = user.id === callerId || (Boolean(callerEmail) && user.email.toLowerCase() === callerEmail);
    if (user.role === "superAdmin" && !callerIsSuperAdmin) {
      setAccountError("Only a super administrator can modify a super administrator account.");
      setAccountNotice(null);
      return;
    }
    if (isSelf && patch.active === false) {
      setAccountError("You cannot deactivate your own administrator account.");
      setAccountNotice(null);
      return;
    }
    if (patch.role === "superAdmin" && !callerIsSuperAdmin) {
      setAccountError("You cannot assign a role higher than your own administrator level.");
      setAccountNotice(null);
      return;
    }

    setUpdatingUserId(user.id);
    setAccountError(null);
    setAccountNotice(null);
    try {
      const token = await auth.getApiToken?.();
      if (!token) throw new Error("Local administrator session is unavailable.");
      const response = await fetch(`${getApiBase()}/api/platform/users/${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        credentials: "omit",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(patch),
        signal: AbortSignal.timeout(12_000),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.ok === false) {
        throw new Error(formatAccountUpdateError(data, response.status));
      }
      if (patch.role !== undefined) {
        setAccountNotice(`Updated role for ${user.email} to ${roleLabel(patch.role)}.`);
      } else if (patch.active === false) {
        setAccountNotice(`Deactivated ${user.email}. They can no longer sign in until reactivated.`);
      } else if (patch.active === true) {
        setAccountNotice(`Reactivated ${user.email}. They can sign in again.`);
      }
      await users.refetch();
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : "Could not update local account.");
    } finally {
      setUpdatingUserId(null);
    }
  }

  return <main className="mx-auto max-w-5xl space-y-6 p-8">
    <h1 className="text-3xl font-semibold">Local Hub administration</h1>
    <p>Administrator: {auth.localHub?.user?.email}. Rights apply to this installation,
      not cloud recruiting records. Each privileged operation retains its server-side authorization.</p>
    <nav aria-label="Local administration" className="flex flex-wrap gap-5 underline">
      <Link href="/local-account">Local account</Link>
      <Link href="/pi-telemetry">Pi fleet</Link>
      <Link href="/hub-governance">Local Governor</Link>
      <Link href="/full-hub-install">Installation and recovery</Link>
    </nav>
    <section className="space-y-3 rounded border border-white/15 p-4" aria-label="Invite local user">
      <h2 className="text-xl font-semibold">Invite a local Hub user</h2>
      <p className="text-sm text-slate-300">Create a one-time offline invitation token for this Hub. Share the token directly with the intended person; they redeem it under Local account → Create invited account.</p>
      <form className="flex flex-wrap items-end gap-3" onSubmit={createInvite}>
        <label className="grid gap-1 text-sm">
          <span>Email</span>
          <input type="email" required value={inviteEmail} onChange={e => setInviteEmail(e.target.value)}
            disabled={inviting} className="rounded border border-white/20 bg-slate-900 px-3 py-2 text-white" placeholder="operator@local.hub" />
        </label>
        <label className="grid gap-1 text-sm">
          <span>Role</span>
          <select value={inviteRole} onChange={e => setInviteRole(e.target.value as "viewer" | "operator" | "admin")}
            disabled={inviting} className="rounded border border-white/20 bg-slate-900 px-3 py-2 text-white">
            <option value="viewer">Viewer</option>
            <option value="operator">Operator</option>
            <option value="admin">Administrator</option>
          </select>
        </label>
        <button type="submit" disabled={inviting} className="rounded bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
          {inviting ? "Creating…" : "Create local invite"}
        </button>
      </form>
      {inviteError && <p role="alert" className="text-sm text-amber-200">{inviteError}</p>}
      {inviteResult && <div role="status" className="space-y-2 rounded border border-emerald-500/40 bg-emerald-950/30 p-3 text-sm">
        <p>One-time invitation created for <strong>{inviteResult.email}</strong> ({inviteResult.role}). It will not be shown again after leaving this page.</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="break-all rounded bg-slate-950 px-2 py-1 text-xs">{inviteResult.token}</code>
          <button type="button" className="rounded border border-emerald-400/50 px-2 py-1 text-xs" onClick={async () => {
            try { await navigator.clipboard.writeText(inviteResult.token); setCopiedToken(true); } catch { /* manual copy */ }
          }}>{copiedToken ? "Copied" : "Copy token"}</button>
        </div>
      </div>}
    </section>
    <section className="space-y-3" aria-label="Pending local invitations">
      <h2 className="text-xl font-semibold">Pending invitations</h2>
      {revokeError && <p role="alert" className="text-sm text-amber-200">{revokeError}</p>}
      {revokeNotice && <p role="status" className="text-sm text-emerald-200">{revokeNotice}</p>}
      {users.isLoading && <p role="status">Reading pending invitations…</p>}
      {!users.isError && users.data && <div className="overflow-x-auto">
        {users.data.pendingInvites.length > 0 ? <table className="w-full text-left"><thead><tr>
          <th>Email</th><th>Role</th><th>Expires</th><th>Action</th>
        </tr></thead><tbody>{users.data.pendingInvites.map(invite => <tr key={invite.id}>
          <td>{invite.email}</td>
          <td>{invite.role}</td>
          <td><time dateTime={invite.expiresAt}>{formatExpiry(invite.expiresAt)}</time></td>
          <td>
            <button
              type="button"
              className="rounded border border-amber-400/50 px-2 py-1 text-xs text-amber-200 disabled:opacity-50"
              disabled={revokingInviteId !== null}
              onClick={() => void revokeInvite(invite)}
              aria-label={`Revoke invitation for ${invite.email}`}
            >
              {revokingInviteId === invite.id ? "Revoking…" : "Revoke"}
            </button>
          </td>
        </tr>)}</tbody></table>
          : <p className="text-sm text-slate-300">No pending local invitations.</p>}
      </div>}
    </section>
    <section className="space-y-3" aria-label="Installation accounts">
      <h2 className="text-xl font-semibold">Installation accounts</h2>
      <button className="rounded border px-3 py-2" onClick={() => void users.refetch()} disabled={users.isFetching}>
        Refresh local accounts
      </button>
      {accountError && <p role="alert" className="text-sm text-amber-200">{accountError}</p>}
      {accountNotice && <p role="status" className="text-sm text-emerald-200">{accountNotice}</p>}
      {users.isLoading && <p role="status">Reading local accounts…</p>}
      {users.isError && <p role="alert">{users.error.message}</p>}
      {!users.isError && users.data && <div className="overflow-x-auto">
        <table className="w-full text-left"><thead><tr>
          <th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th>
        </tr></thead><tbody>{users.data.users.map(user => {
          const isSelf = user.id === callerId || (Boolean(callerEmail) && user.email.toLowerCase() === callerEmail);
          const protectedSuperAdmin = user.role === "superAdmin" && !callerIsSuperAdmin;
          const isUpdating = updatingUserId === user.id;
          const disableRoleChange = updatingUserId !== null || protectedSuperAdmin;
          const disableActiveToggle = updatingUserId !== null || protectedSuperAdmin || (isSelf && user.active);
          const availableRoles = ROLE_OPTIONS.filter(opt =>
            callerIsSuperAdmin || opt.value !== "superAdmin" || user.role === "superAdmin",
          );
          const roleOptions = availableRoles.some(opt => opt.value === user.role)
            ? availableRoles
            : [...availableRoles, { value: user.role as LocalRole, label: user.role }];
          return <tr key={user.id}>
            <td>{user.name}</td>
            <td>{user.email}</td>
            <td>
              <select
                aria-label={`Role for ${user.email}`}
                value={user.role}
                disabled={disableRoleChange}
                title={protectedSuperAdmin ? "Only a super administrator can modify a super administrator account" : undefined}
                onChange={e => void updateAccount(user, { role: e.target.value as LocalRole })}
                className="rounded border border-white/20 bg-slate-900 px-2 py-1 text-sm text-white disabled:opacity-50"
              >
                {roleOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </td>
            <td>{user.active ? "Active" : "Inactive"}</td>
            <td>
              <button
                type="button"
                className={user.active
                  ? "rounded border border-amber-400/50 px-2 py-1 text-xs text-amber-200 disabled:opacity-50"
                  : "rounded border border-emerald-400/50 px-2 py-1 text-xs text-emerald-200 disabled:opacity-50"}
                disabled={disableActiveToggle}
                title={protectedSuperAdmin
                  ? "Only a super administrator can modify a super administrator account"
                  : isSelf && user.active
                    ? "You cannot deactivate your own administrator account"
                    : undefined}
                onClick={() => void updateAccount(user, { active: !user.active })}
                aria-label={user.active ? `Deactivate ${user.email}` : `Reactivate ${user.email}`}
              >
                {isUpdating ? "Updating…" : user.active ? "Deactivate" : "Reactivate"}
              </button>
            </td>
          </tr>;
        })}</tbody></table>
        {!users.data.users.length && <p>No local accounts were returned. No replacement accounts have been created.</p>}
      </div>}
    </section>
    <p>Existing accounts, keys, records and Pi enrollment remain unchanged.
      This view does not silently promote accounts or infer cloud ownership from email.</p>
  </main>;
}
