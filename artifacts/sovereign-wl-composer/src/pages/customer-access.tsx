import { workspaceActionLabel } from '@/lib/workspace-copy';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowRight, Building2, Check, Clipboard, KeyRound, LockKeyhole, Plus, RefreshCw, ShieldCheck, UserPlus, Users, X } from 'lucide-react';
import { createCustomerApi, useCustomerSession, type ApiKey, type AuditEvent, type CustomerMe, type Member, type Profile } from '@/lib/customer-api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

const emailValid = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) && value.length <= 254;
const slugValid = (value: string) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value);
const date = (value: string | null | undefined) => value ? new Date(value).toLocaleString() : 'Never';
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : 'The request could not be completed. Try again.';

export default function CustomerAccessPage() {
  const session = useCustomerSession();
  if (!session.isLoaded) return <div aria-label="Loading Clerk session" className="mx-auto max-w-5xl space-y-4 p-8 animate-pulse"><div className="h-20 rounded-xl bg-muted" /><div className="h-60 rounded-xl bg-muted" /></div>;
  if (!session.isSignedIn || !session.userId) return <div className="mx-auto max-w-3xl p-6 md:p-12"><Card><CardContent className="py-12 text-center"><ShieldCheck className="mx-auto mb-4 h-9 w-9 text-accent" /><h1 className="text-2xl font-semibold">Verified Clerk sign-in required</h1><p className="mx-auto mt-3 max-w-lg text-sm text-muted-foreground">Workspace provisioning and membership require your verified Clerk email. A Pi Fleet session or local workspace settings do not grant workspace access.</p><Button className="mt-6" data-testid="button-clerk-sign-in" onClick={session.needsVerification ? session.openUserProfile : session.openSignIn}>{session.needsVerification ? 'Verify email in Clerk profile' : 'Sign in with Clerk'}</Button><p className="mt-3 text-xs text-muted-foreground">If sign-in does not open, ask your administrator to configure the Clerk publishable key for this deployment.</p></CardContent></Card></div>;
  return <CustomerAccessSession key={session.userId} />;
}

function CustomerAccessSession() {
  const session = useCustomerSession();
  const api = useMemo(() => createCustomerApi(session), [session.userId, session.getToken, session.currentUserId]);
  const [directory, setDirectory] = useState<CustomerMe | null>(null);
  const [slug, setSlug] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [users, setUsers] = useState<Member[]>([]);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [nextBeforeId, setNextBeforeId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [provisionError, setProvisionError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState<'people' | 'keys' | 'activity'>('people');
  const [form, setForm] = useState({ slug: '', name: '', superUserEmail: '' });
  const [invite, setInvite] = useState({ email: '', role: 'member' });
  const [secret, setSecret] = useState('');
  const [copied, setCopied] = useState(false);
  const [created, setCreated] = useState<{ name: string; slug: string; email: string } | null>(null);
  const directoryRequest = useRef(0);

  const refreshDirectory = useCallback(async () => {
    const requestId = ++directoryRequest.current;
    setLoading(true); setError('');
    try {
      const result = await api.me();
      if (requestId !== directoryRequest.current) return;
      setDirectory(result);
      setSlug(previous => result.memberships?.some(m => m.slug === previous) ? previous : (result.memberships?.[0]?.slug ?? ''));
    } catch (cause) { if (requestId === directoryRequest.current) { setDirectory(null); setSlug(''); setError(errorText(cause)); } }
    finally { if (requestId === directoryRequest.current) setLoading(false); }
  }, [api]);

  useEffect(() => { void refreshDirectory(); }, [refreshDirectory]);
  useEffect(() => {
    const onFocus = () => {
      setSecret(''); setCopied(false); setProfile(null); setUsers([]); setKeys([]); setEvents([]); setNextBeforeId(null);
      setSlug(''); setDirectory(null);
      void refreshDirectory();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshDirectory]);
  useEffect(() => {
    setSecret(''); setCopied(false); setProfile(null); setUsers([]); setKeys([]); setEvents([]); setNextBeforeId(null); setDetailError('');
    if (!slug) return;
    let cancelled = false;
    setDetailLoading(true);
    async function load() {
      try {
        const nextProfile = await api.profile(slug);
        const privileged = nextProfile.role === 'superuser';
        const [people, accessKeys, activity] = privileged
          ? await Promise.all([api.users(slug), api.keys(slug), api.audit(slug)])
          : [{ users: [] }, { keys: [] }, { events: [], nextBeforeId: null }];
        if (!cancelled) { setProfile(nextProfile); setUsers(people.users ?? []); setKeys(accessKeys.keys ?? []); setEvents(activity.events ?? []); setNextBeforeId(activity.nextBeforeId ?? null); }
      } catch (cause) { if (!cancelled) setDetailError(errorText(cause)); }
      finally { if (!cancelled) setDetailLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, [slug, api]);

  async function run(label: string, task: () => Promise<void>) {
    setBusy(label); setMessage(''); setDetailError('');
    try { await task(); } catch (cause) { setDetailError(errorText(cause)); }
    finally { setBusy(''); }
  }
  function provision(event: React.FormEvent) {
    event.preventDefault();
    const data = { slug: form.slug.trim().toLowerCase(), name: form.name.trim(), superUserEmail: form.superUserEmail.trim().toLowerCase() };
    if (!slugValid(data.slug) || !data.name || data.name.length > 160 || !emailValid(data.superUserEmail)) {
      setProvisionError('Enter a valid lowercase slug, organization name (up to 160 characters), and superuser email.'); return;
    }
    setBusy('provision'); setProvisionError(''); setMessage('');
    void api.provision(data).then(async result => {
      setCreated({ name: result.customer.name, slug: result.customer.slug, email: result.initialSuperuser.email });
      setForm({ slug: '', name: '', superUserEmail: '' });
      await refreshDirectory();
      setMessage('Workspace created. The first superuser is pending until they verify and sign in with this exact email.');
    }).catch(cause => setProvisionError(errorText(cause))).finally(() => setBusy(''));
  }
  function inviteUser(event: React.FormEvent) {
    event.preventDefault();
    if (!emailValid(invite.email)) { setDetailError('Enter a valid email address.'); return; }
    void run('invite', async () => {
      const result = await api.invite(slug, invite.email.trim().toLowerCase(), invite.role);
      setUsers(current => [...current, result.user]);
      setInvite({ email: '', role: 'member' });
      setMessage(`Invitation recorded for ${result.user.email}. They must sign in with this verified email to activate access.`);
    });
  }
  function updateUser(user: Member) {
    const status = user.status === 'disabled' ? 'active' : 'disabled';
    if (!window.confirm(`${status === 'disabled' ? 'Disable' : 'Enable'} ${user.email}?`)) return;
    void run(`user-${user.id}`, async () => {
      const result = await api.setUserStatus(slug, user.id, status);
      setUsers(current => current.map(item => item.id === user.id ? result.user : item));
      setMessage(`${user.email} is now ${result.user.status}.`);
    });
  }
  function createKey() {
    if (!window.confirm('Issue a new read-only Connect status key? It will be displayed only once.')) return;
    void run('key-create', async () => {
      setSecret('');
      const result = await api.createKey(slug);
      setKeys(current => [result.key, ...current]);
      setSecret(result.apiKey);
      setCopied(false);
      setMessage('Key issued. Copy it now; it cannot be retrieved again.');
    });
  }
  function revokeKey(key: ApiKey) {
    if (!window.confirm(`Revoke ${key.key_prefix}…? Systems using it will lose access immediately.`)) return;
    void run(`key-${key.id}`, async () => {
      await api.revokeKey(slug, key.id);
      setSecret('');
      setKeys(current => current.map(item => item.id === key.id ? { ...item, revoked_at: new Date().toISOString() } : item));
      setMessage('Key revoked.');
    });
  }
  async function copyKey() {
    try { await navigator.clipboard.writeText(secret); setCopied(true); }
    catch { setDetailError('Clipboard access was denied. Select and copy the key manually before leaving this page.'); }
  }
  function loadMoreAudit() {
    if (!nextBeforeId) return;
    void run('audit-more', async () => {
      const result = await api.audit(slug, nextBeforeId);
      setEvents(current => [...current, ...result.events]);
      setNextBeforeId(result.nextBeforeId);
    });
  }

  return <div className="mx-auto w-full max-w-7xl px-4 py-7 md:px-9 md:py-10 animate-in fade-in duration-300">
    <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="mb-2 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[.2em] text-accent"><ShieldCheck className="h-4 w-4" /> Workspace administration</p>
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Membership & access</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Provision a tenant, invite verified identities, and manage narrowly scoped connection credentials. Workspace permissions are enforced by the server.</p>
      </div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void refreshDirectory()} disabled={loading} data-testid="button-refresh-customers"><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button><Button variant="ghost" onClick={() => void session.signOut()} data-testid="button-clerk-sign-out">Sign out</Button></div>
    </div>
    {message && <div role="status" data-testid="status-customer-message" className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-emerald-600/25 bg-emerald-500/10 p-4 text-sm"><span>{message}</span><button aria-label="Dismiss message" data-testid="button-dismiss-message" onClick={() => setMessage('')}><X className="h-4 w-4" /></button></div>}
    {loading ? <div aria-label="Loading workspace memberships" className="space-y-4 animate-pulse"><div className="h-28 rounded-xl bg-muted" /><div className="h-64 rounded-xl bg-muted/70" /></div>
      : error ? <Card className="border-destructive/30"><CardContent className="py-10"><h2 className="font-semibold">Could not load workspace access</h2><p role="alert" data-testid="error-customer-directory" className="my-2 text-sm text-muted-foreground">{error}</p><p className="mb-4 text-sm text-muted-foreground">{error.includes('authentication') || error.includes('401') ? 'Sign in through Guardian QS using a verified account, then retry.' : 'Your session or the workspace service may be unavailable.'}</p><Button onClick={() => void refreshDirectory()}>Retry</Button></CardContent></Card>
      : <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <Card className="overflow-hidden"><CardHeader className="border-b bg-secondary/25 pb-4"><CardTitle className="flex items-center gap-2 text-base"><Building2 className="h-4 w-4 text-accent" /> Workspaces</CardTitle></CardHeader><CardContent className="p-2">
            {(directory?.memberships ?? []).length ? directory!.memberships.map(membership => <button key={membership.slug} type="button" data-testid={`button-workspace-${membership.slug}`} onClick={() => { setSlug(membership.slug); setTab('people'); setMessage(''); }} className={`w-full rounded-md px-3 py-3 text-left transition-colors ${slug === membership.slug ? 'bg-secondary text-foreground' : 'hover:bg-secondary/50 text-muted-foreground'}`}><span className="block truncate text-sm font-semibold">{membership.name || membership.slug}</span><span className="mt-1 block font-mono text-[11px]">/{membership.slug} · {membership.role} · {membership.status}</span></button>) : <p className="px-3 py-5 text-sm text-muted-foreground">No workspace memberships yet. An administrator can provision a workspace below, or ask a superuser to invite your verified email.</p>}
          </CardContent></Card>
          <div className="rounded-xl border bg-secondary/20 p-5"><LockKeyhole className="mb-3 h-5 w-5 text-accent" /><h3 className="text-sm font-semibold">Identity, not a local password</h3><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Membership begins pending. Access activates only after the invited email is verified and used to sign in through its established provider. No password is created in this console.</p></div>
        </aside>
        <main className="min-w-0 space-y-6">
          {slug && profile?.role === 'superuser' && !detailLoading && !detailError && <Card className="border-accent/30">
            <CardHeader><CardTitle className="text-lg">CUI Enclave &amp; secure communications</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">Prepare this workspace&apos;s existing admins for secure communications. Registration remains pending until verified enclave identity, certificate and encryption-key enrollment; platform-admin access is separate.</p>
              <a data-testid="link-workspace-secure-comms" href={`/guardian-crm/secure-comms?workspace=${encodeURIComponent(slug)}`} className="inline-flex rounded-md border border-accent/40 px-4 py-2 text-sm text-accent">Open workspace enclave &amp; enrollment</a>
              <p className="text-xs text-muted-foreground">CUI is sent directly from the browser to the separately configured mTLS enclave, never through the White Label API.</p>
            </CardContent>
          </Card>}
          {directory?.canProvision && <a data-testid="link-platform-secure-comms" href="/guardian-crm/secure-comms" className="inline-flex rounded-md border px-4 py-2 text-sm">Platform-admin secure-comms enrollment</a>}
          {directory?.canProvision && <Card className="border-accent/25"><CardHeader><div className="flex items-center gap-2"><Plus className="h-5 w-5 text-accent" /><CardTitle className="text-lg">Provision a workspace</CardTitle></div><p className="text-sm text-muted-foreground">Platform administrator only. This creates a real tenant and a pending first superuser; it does not issue credentials.</p></CardHeader><CardContent><form onSubmit={provision} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="customer-name">Organization name</Label><Input id="customer-name" data-testid="input-customer-name" value={form.name} maxLength={160} required onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Organization name" /></div>
            <div className="space-y-2"><Label htmlFor="customer-slug">Tenant slug</Label><Input id="customer-slug" data-testid="input-customer-slug" value={form.slug} maxLength={63} required pattern="[a-z0-9]([a-z0-9-]*[a-z0-9])?" onChange={e => setForm({ ...form, slug: e.target.value.toLowerCase() })} placeholder="organization-name" /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="superuser-email">First superuser · verified sign-in email</Label><Input id="superuser-email" data-testid="input-superuser-email" type="email" required value={form.superUserEmail} onChange={e => setForm({ ...form, superUserEmail: e.target.value })} placeholder="admin@organization.com" /></div>
            <div className="sm:col-span-2"><Button type="submit" data-testid="button-provision-customer" disabled={!!busy}>Create workspace <ArrowRight className="ml-2 h-4 w-4" /></Button></div>
          </form>{provisionError && <p role="alert" data-testid="error-provision-customer" className="mt-3 text-sm text-destructive">{provisionError}</p>}{created && <div data-testid="status-created-customer" className="mt-5 rounded-lg border bg-secondary/30 p-4 text-sm"><strong>{created.name}</strong> · /{created.slug}<p className="mt-1 text-muted-foreground">{created.email} is pending. Ask them to verify that email with their sign-in provider and sign in before opening this workspace. Provisioning does not send an invitation email.</p></div>}</CardContent></Card>}
          {!slug ? !directory?.canProvision && <Card><CardContent className="py-12 text-center"><Building2 className="mx-auto mb-3 h-8 w-8 text-accent" /><h2 className="font-semibold">No workspace access</h2><p className="mt-2 text-sm text-muted-foreground">Ask a workspace superuser to add the verified email you use to sign in.</p></CardContent></Card> : <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-5 py-4"><div><div className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Current tenant</div><h2 className="mt-1 text-lg font-semibold" data-testid="text-current-workspace">/{slug}</h2></div><Badge variant="outline">{profile?.role || 'Checking access'}</Badge></div>
            {detailLoading ? <div aria-label="Loading workspace details" className="space-y-3 animate-pulse"><div className="h-24 rounded-xl bg-muted" /><div className="h-52 rounded-xl bg-muted/70" /></div> : detailError && !profile ? <Card><CardContent className="py-8"><p role="alert" data-testid="error-customer-detail" className="text-sm text-destructive">{detailError}</p><Button variant="outline" className="mt-4" onClick={() => setSlug(current => { setSlug(''); return current; })}>Retry workspace</Button></CardContent></Card> : profile && <>
              <Card><CardContent className="grid gap-5 p-5 sm:grid-cols-2"><div><p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Your membership</p><p className="mt-2 break-all font-semibold" data-testid="text-profile-email">{profile.email}</p><p className="mt-1 text-xs text-muted-foreground">{profile.role} · {profile.status} · last seen {date(profile.lastSeen)}</p></div><div><p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Sign-in & password</p><p className="mt-2 text-sm leading-relaxed" data-testid="text-password-guidance">{profile.passwordGuidance?.changePassword || 'Passwords are managed in your Clerk account.'}</p><Button className="mt-3" size="sm" variant="outline" data-testid="button-manage-clerk-account" onClick={session.openUserProfile}>Manage Clerk account</Button></div></CardContent></Card>
              {profile.role === 'superuser' ? <>
                <div role="tablist" aria-label="Workspace governance" className="flex gap-1 overflow-x-auto border-b">
                  {([['people', Users, 'People'], ['keys', KeyRound, 'API keys'], ['activity', Activity, 'Audit trail']] as const).map(([value, Icon, label]) => <button key={value} role="tab" aria-selected={tab === value} data-testid={`tab-${value}`} onClick={() => { setTab(value); setSecret(''); setDetailError(''); }} className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm ${tab === value ? 'border-accent font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground'}`}><Icon className="h-4 w-4" />{label}</button>)}
                </div>
                {detailError && <p role="alert" data-testid="error-governance" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{detailError}</p>}
                {tab === 'people' && <Card><CardHeader><CardTitle className="text-lg">Workspace members</CardTitle><p className="text-sm text-muted-foreground">Invites record membership only. The person activates it by signing in with a verified matching email.</p></CardHeader><CardContent className="space-y-6"><form onSubmit={inviteUser} className="flex flex-col gap-3 rounded-lg border bg-secondary/20 p-4 sm:flex-row sm:items-end"><div className="min-w-0 flex-1 space-y-2"><Label htmlFor="invite-email">Verified email</Label><Input id="invite-email" data-testid="input-invite-email" type="email" required value={invite.email} onChange={e => setInvite({ ...invite, email: e.target.value })} placeholder="colleague@organization.com" /></div><div className="space-y-2"><Label htmlFor="invite-role">Role</Label><select id="invite-role" data-testid="select-invite-role" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={invite.role} onChange={e => setInvite({ ...invite, role: e.target.value })}><option value="member">Member</option><option value="superuser">Superuser</option></select></div><Button type="submit" data-testid="button-invite-user" disabled={!!busy}><UserPlus className="mr-2 h-4 w-4" />Add member</Button></form>
                  <div className="divide-y">{users.length ? users.map(user => <div key={user.id} data-testid={`row-user-${user.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="break-all text-sm font-semibold">{user.email}</p><p className="mt-1 text-xs text-muted-foreground">{user.role} · last seen {date(user.last_seen)}</p></div><div className="flex items-center gap-2"><Badge variant="outline">{user.status}</Badge>{user.status !== 'pending' && <Button variant="outline" size="sm" disabled={!!busy} data-testid={`button-status-user-${user.id}`} onClick={() => updateUser(user)}>{user.status === 'disabled' ? 'Enable' : 'Disable'}</Button>}</div></div>) : <p className="py-8 text-center text-sm text-muted-foreground">No members returned for this tenant.</p>}</div>
                </CardContent></Card>}
                {tab === 'keys' && <div className="space-y-5"><Card><CardHeader><CardTitle className="text-lg">Connect credentials</CardTitle><p className="text-sm text-muted-foreground">Exactly one permission: <code className="font-mono text-foreground">GET /white-label/connect/status</code>. Read-only workspace connection status; no users, fleet, audit, or branding access. Send via the <code className="font-mono text-foreground">x-white-label-key</code> header only.</p></CardHeader><CardContent><Button data-testid="button-create-api-key" disabled={!!busy} onClick={createKey}><Plus className="mr-2 h-4 w-4" />Issue read-only key</Button>
                  {secret && <div className="mt-5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4"><div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">Copy this key now</h3><p className="mt-1 text-xs">Shown once. It is not saved in this browser and disappears when you switch accounts, workspaces, or tabs.</p></div><button aria-label="Hide key" data-testid="button-hide-api-key" onClick={() => setSecret('')}><X className="h-4 w-4" /></button></div><div className="mt-3 flex flex-col gap-2 sm:flex-row"><Input readOnly aria-label="One-time API key" data-testid="input-onetime-api-key" value={secret} className="min-w-0 font-mono text-xs" onFocus={e => e.target.select()} /><Button variant="outline" data-testid="button-copy-api-key" onClick={() => void copyKey()}>{copied ? <Check className="mr-2 h-4 w-4" /> : <Clipboard className="mr-2 h-4 w-4" />}{copied ? 'Copied' : 'Copy'}</Button></div></div>}
                </CardContent></Card><Card><CardHeader><CardTitle className="text-base">Issued keys</CardTitle></CardHeader><CardContent className="divide-y">{keys.length ? keys.map(key => <div key={key.id} data-testid={`row-api-key-${key.id}`} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-mono text-sm">{key.key_prefix}… <Badge variant="outline">{key.revoked_at ? 'Revoked' : 'Active'}</Badge></p><p className="mt-2 text-xs text-muted-foreground">connect:status:read · issued {date(key.created_at)} · last used {date(key.last_used_at)}</p></div>{!key.revoked_at && <Button size="sm" variant="destructive" disabled={!!busy} data-testid={`button-revoke-api-key-${key.id}`} onClick={() => revokeKey(key)}>Revoke</Button>}</div>) : <p className="py-8 text-center text-sm text-muted-foreground">No API keys issued. Create one only when an integration needs connection status.</p>}</CardContent></Card></div>}
                {tab === 'activity' && <Card><CardHeader><CardTitle className="text-lg">Audit trail</CardTitle><p className="text-sm text-muted-foreground">Server-recorded workspace access and credential actions.</p></CardHeader><CardContent className="divide-y">{events.length ? events.map(event => <div key={event.id} data-testid={`row-audit-${event.id}`} className="flex flex-wrap justify-between gap-2 py-4 text-sm"><div><p className="font-semibold">{workspaceActionLabel(event.action)}</p><p className="mt-1 break-all text-xs text-muted-foreground">{event.actor}{event.target ? ` → ${event.target}` : ''}</p></div><time className="text-xs text-muted-foreground">{date(event.createdAt)}</time></div>) : <p className="py-8 text-center text-sm text-muted-foreground">No audit events returned for this workspace.</p>}{nextBeforeId && <div className="pt-4"><Button variant="outline" onClick={loadMoreAudit} disabled={!!busy} data-testid="button-more-audit">Load earlier events</Button></div>}</CardContent></Card>}
              </> : <Card><CardContent className="flex gap-3 py-8"><ShieldCheck className="h-5 w-5 shrink-0 text-accent" /><div><p className="font-semibold">Member access confirmed</p><p className="mt-1 text-sm text-muted-foreground">Only workspace superusers can manage people, API keys, and audit records. Ask a superuser if you need governance access.</p></div></CardContent></Card>}
            </>}
          </>}
        </main>
      </div>}
  </div>;
}