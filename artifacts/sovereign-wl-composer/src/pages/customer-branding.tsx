import React, { useEffect, useMemo, useState } from 'react';
import { createCustomerApi, CustomerApiError, useCustomerSession, validateLogo, type Membership } from '@/lib/customer-api';
import { applyBfsLogo } from '@/lib/bfs-logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function CustomerBranding() {
  const session = useCustomerSession();
  return <CustomerLogoSession key={session.userId ?? 'signed-out'} />;
}

function CustomerLogoSession() {
  const session = useCustomerSession();
  const api = useMemo(() => createCustomerApi(session), [session.userId, session.getToken, session.currentUserId]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [slug, setSlug] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoLoading, setLogoLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const [identityRevision, setIdentityRevision] = useState(0);
  useEffect(() => {
    if (!session.isSignedIn || !session.userId) {
      setMemberships([]); setSlug(''); setLoading(false); return;
    }
    let live = true;
    setLoading(true); setError('');
    api.me().then(result => {
      if (!live) return;
      setMemberships(result.memberships ?? []);
      setSlug(previous => result.memberships?.some(member => member.slug === previous) ? previous : result.memberships?.[0]?.slug ?? '');
    }).catch(cause => {
      if (live) { setMemberships([]); setSlug(''); setError(cause instanceof Error ? cause.message : 'Membership unavailable.'); }
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [api, session.isSignedIn, session.userId, identityRevision]);
  useEffect(() => {
    let live = true;
    setLogoUrl('');
    if (!slug) { setLogoLoading(false); return; }
    setLogoLoading(true);
    api.logo(slug).then(blob => { if (live) setLogoUrl(URL.createObjectURL(blob)); })
      .catch(cause => {
        if (live && (!(cause instanceof CustomerApiError) || cause.status !== 404))
          setError(cause instanceof Error ? cause.message : 'Saved logo unavailable.');
      }).finally(() => { if (live) setLogoLoading(false); });
    return () => { live = false; };
  }, [api, slug, revision]);
  useEffect(() => () => { if (logoUrl) URL.revokeObjectURL(logoUrl); }, [logoUrl]);
  useEffect(() => {
    const refresh = () => { setLogoUrl(''); setMemberships([]); setSlug(''); setMessage(''); setIdentityRevision(value => value + 1); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);
  const role = memberships.find(member => member.slug === slug)?.role;
  async function save(file?: File, bfs = false) {
    if (!slug || role !== 'superuser') return;
    if (!bfs && !file) return;
    const invalid = file ? validateLogo(file) : null;
    if (invalid) { setError(invalid); return; }
    const target = slug;
    setBusy(true); setError(''); setMessage('');
    try {
      if (bfs) await applyBfsLogo({ slug: target, role, baseUrl: import.meta.env.BASE_URL, upload: (workspace, logo) => api.uploadLogo(workspace, logo) });
      else await api.uploadLogo(target, file!);
      setRevision(value => value + 1);
      setMessage(`Logo saved privately for /${target}. Other workspaces were not changed.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Logo was not saved.'); }
    finally { setBusy(false); }
  }
  return <div className="mx-auto w-full max-w-3xl space-y-6 p-6 md:p-10">
    <header><p className="text-xs font-mono uppercase tracking-widest text-accent">Guardian Posse · Customer workspaces</p>
      <h1 className="mt-3 text-3xl font-semibold">Saved customer logos</h1>
      <p className="mt-3 text-sm text-muted-foreground">Manage the private logo stored for a verified customer workspace. Names, colors and launch approvals are managed in Customer workspaces.</p></header>
    {!session.isLoaded ? <p role="status">Loading verified session…</p> : !session.isSignedIn
      ? <div className="rounded-xl border p-6"><h2 className="font-semibold">Verified Clerk sign-in required</h2>
        <p className="my-3 text-sm text-muted-foreground">Local operator access does not grant customer membership.</p>
        <Button onClick={session.needsVerification ? session.openUserProfile : session.openSignIn} data-testid="button-logo-clerk-sign-in">{session.needsVerification ? 'Verify email in Clerk profile' : 'Sign in with Clerk'}</Button></div>
      : loading ? <p role="status">Loading customer membership…</p>
        : memberships.length ? <section className="space-y-5 rounded-xl border p-6">
          <Label htmlFor="logo-workspace">Customer workspace</Label>
          <select id="logo-workspace" data-testid="select-logo-workspace" disabled={busy} value={slug}
            onChange={event => { setSlug(event.target.value); setError(''); setMessage(''); }}
            className="h-10 w-full rounded-md border bg-background px-3 text-sm">
            {memberships.map(member => <option key={member.slug} value={member.slug}>{member.name || member.slug} · /{member.slug} · {member.role}</option>)}
          </select>
          {logoLoading ? <p role="status">Loading saved logo…</p> : logoUrl ? <img src={logoUrl} alt={`Saved logo for ${slug}`} data-testid="img-saved-logo" className="h-24 max-w-full object-contain" />
            : <p className="text-sm text-muted-foreground">{error ? 'Logo availability could not be established.' : 'No saved logo available.'}</p>}
          {role === 'superuser' ? <div className="space-y-3">
            <Label htmlFor="logo-file">Upload replacement · PNG, JPEG or WebP, up to 2 MiB</Label>
            <Input id="logo-file" data-testid="input-logo-file" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
              onChange={event => { void save(event.target.files?.[0]); event.target.value = ''; }} />
            <Button disabled={busy} onClick={() => void save(undefined, true)} data-testid="button-apply-bfs-logo">Apply BFS logo to /{slug}</Button>
            <p className="text-xs text-muted-foreground">{busy ? 'Saving securely…' : 'A replacement changes only the selected customer logo.'}</p>
          </div> : <p className="text-sm text-muted-foreground">Only a workspace superuser can replace this logo.</p>}
        </section> : !error ? <p>No customer membership found. Request access from a workspace superuser.</p> : null}
    {error && <div role="alert" className="text-sm text-destructive"><p data-testid="error-logo">{error}</p><Button variant="outline" onClick={() => { setRevision(value => value + 1); setIdentityRevision(value => value + 1); }}>Retry saved workspace</Button></div>}
    {message && <p role="status" data-testid="status-logo" className="text-sm text-emerald-700">{message}</p>}
  </div>;
}
