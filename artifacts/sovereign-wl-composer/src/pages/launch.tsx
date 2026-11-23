import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearch } from 'wouter';
import type { CustomerDeploymentConfig, CustomerDeploymentView } from '@workspace/api-client-react';
import { createCustomerApi, useCustomerSession, type CustomerMe, type GovernanceRecord, type LaunchResult, type Workspace } from '@/lib/customer-api';
import { isSuperuser, readableOn, safeLaunchUrl, validateBranding, workspaceSlugFromSearch, type BrandingForm } from '@/lib/launch-logic';
import { WorkspaceEvidence } from '@/components/launch/workspace-evidence';
import { DeploymentProfileEditor, type DeploymentProfileValue } from '@/components/launch/deployment-profile-editor';

const errText = (e: unknown) => (e instanceof Error ? e.message : 'The request could not be completed.');
const blank: BrandingForm = { slug: '', name: '', tagline: '', primaryColor: '#1f4d4a', secondaryColor: '#c98b3c', backgroundColor: '#f6f3ea' };
const field = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

export default function LaunchPage() {
  const s = useCustomerSession();
  if (!s.isLoaded) return <div aria-label="Loading sign-in" className="mx-auto max-w-4xl animate-pulse space-y-4 p-8"><div className="h-24 rounded-xl bg-muted" /><div className="h-64 rounded-xl bg-muted" /></div>;
  if (!s.isSignedIn || !s.userId) return <div className="gp-forest-stage flex min-h-full flex-1 items-start justify-center p-6 md:p-12" data-testid="launch-signin"><div className="w-full max-w-2xl rounded-2xl border bg-card p-6 text-center sm:p-10">
    <p className="font-mono text-[11px] uppercase tracking-[.2em] text-accent">White Label Workspaces</p>
    <h1 className="mt-3 text-2xl font-semibold">{s.needsVerification ? 'Verify your email to continue' : 'Sign in to create your workspace'}</h1>
    <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">{s.needsVerification ? 'Your Clerk account email is not verified. Verify it in your profile, then return to this page.' : 'Creating a workspace is tied to your verified Clerk identity. After signing in you stay on this page.'}</p>
    <button type="button" data-testid="button-launch-sign-in" onClick={s.needsVerification ? s.openUserProfile : s.openSignIn} className="mt-6 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">{s.needsVerification ? 'Open account profile' : 'Sign in'}</button>
    <p className="mt-3 text-xs text-muted-foreground">If nothing opens, the sign-in provider may be unavailable or not configured. Contact your administrator.</p></div></div>;
  return <LaunchSession key={s.userId} />;
}

function LaunchSession() {
  const session = useCustomerSession();
  const api = useMemo(() => createCustomerApi(session), [session.userId, session.getToken, session.currentUserId]);
  const [me, setMe] = useState<CustomerMe | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [ws, setWs] = useState<Workspace | null>(null);
  const [gov, setGov] = useState<GovernanceRecord[]>([]);
  const [limits, setLimits] = useState<string[]>([]);
  const [form, setForm] = useState<BrandingForm>(blank);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [digest, setDigest] = useState<{ value?: string; matches?: boolean }>({});
  const [refreshError, setRefreshError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [launched, setLaunched] = useState<{ url: string; r: LaunchResult } | null>(null);
  const [deployment, setDeployment] = useState<CustomerDeploymentView>();
  const [profile, setProfile] = useState<DeploymentProfileValue | null>(null);
  const seq = useRef(0);
  const search = useSearch();
  const profileKey = (p: DeploymentProfileValue | null | undefined) =>
    p ? JSON.stringify([p.profileId, [...p.products].sort(), [...p.targets].sort()]) : '';
  const profileDirty = profileKey(profile) !== profileKey(deployment?.configuration);
  function reflectDeployment(d: CustomerDeploymentView | undefined) {
    setDeployment(d); setProfile(d?.configuration ?? null);
  }

  const loadMe = useCallback(async () => {
    setLoading(true); setLoadError('');
    try { setMe(await api.me()); } catch (e) { setMe(null); setLoadError(errText(e)); } finally { setLoading(false); }
  }, [api]);
  useEffect(() => { void loadMe(); }, [loadMe]);
  useEffect(() => {
    const slug = workspaceSlugFromSearch(search);
    if (slug) void open(slug);
  }, [api, search]);

  async function open(slug: string) {
    const id = ++seq.current;
    setBusy('open'); setError(''); setRefreshError(''); setNote(''); setLaunched(null); setConfirm(false);
    try {
      const d = await api.workspace(slug);
      if (id !== seq.current) return;
      if (d.workspace.slug !== slug) throw new Error('The service returned a different workspace.');
      setWs(d.workspace); setGov(d.governance ?? []); setLimits(d.limitations ?? []); setDigest({ value: d.currentConfigurationDigest, matches: d.launchApprovalMatchesCurrentConfiguration });
      reflectDeployment(d.deployment);
      const { name, tagline, primaryColor, secondaryColor, backgroundColor } = d.workspace;
      setForm({ slug, name, tagline, primaryColor, secondaryColor, backgroundColor });
    } catch (e) { if (id === seq.current) { setWs(null); setError(errText(e)); } }
    finally { if (id === seq.current) setBusy(''); }
  }

  async function create(ev: React.FormEvent) {
    ev.preventDefault();
    const data = { ...form, slug: form.slug.trim().toLowerCase(), name: form.name.trim(), tagline: form.tagline.trim() };
    const bad = validateBranding(data, true);
    if (bad) { setError(bad); return; }
    setBusy('create'); setError(''); setNote(''); setLaunched(null);
    try {
      const r = await api.createWorkspace(data);
      if (r.workspace.slug !== data.slug) throw new Error('The service returned a different workspace.');
      setWs(r.workspace); setGov([]); setLimits([]); setDigest({ matches: false }); setConfirm(false); reflectDeployment(undefined);
      setForm({ slug: r.workspace.slug, name: r.workspace.name, tagline: r.workspace.tagline,
        primaryColor: r.workspace.primaryColor, secondaryColor: r.workspace.secondaryColor,
        backgroundColor: r.workspace.backgroundColor });
      setNote('Workspace saved. It is not launched yet.');
      void loadMe();
      try {
        const d = await api.workspace(r.workspace.slug);
        if (d.workspace.slug !== r.workspace.slug) throw new Error('The service returned a different workspace.');
        setWs(d.workspace); setGov(d.governance ?? []); setLimits(d.limitations ?? []);
        setDigest({ value: d.currentConfigurationDigest, matches: d.launchApprovalMatchesCurrentConfiguration });
        reflectDeployment(d.deployment);
        setRefreshError('');
      } catch (refresh) {
        setRefreshError(`Workspace was saved, but details could not be refreshed: ${errText(refresh)}`);
      }
      setBusy('');
    } catch (e) { setError(errText(e)); setBusy(''); }
  }

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    if (!ws || !isSuperuser(ws.role)) { setError('Only a workspace superuser can save branding.'); return; }
    const { slug: _s, ...patch } = form;
    const bad = validateBranding(form, false);
    if (bad) { setError(bad); return; }
    setBusy('save'); setError(''); setNote('');
    try { const r = await api.updateWorkspace(ws.slug, { ...patch, name: patch.name.trim(), tagline: patch.tagline.trim() }); setWs(r.workspace); setDigest(d => ({ ...d, matches: false })); setNote('Branding saved. The workspace is back to onboarding; the new configuration needs a new explicit launch approval.'); try { const d = await api.workspace(ws.slug); setGov(d.governance ?? []); setLimits(d.limitations ?? []); setDigest({ value: d.currentConfigurationDigest, matches: d.launchApprovalMatchesCurrentConfiguration }); setRefreshError(''); } catch (re) { setDigest({ matches: false }); setRefreshError(`Branding was saved, but governance and digest could not be refreshed: ${errText(re)}`); } }
    catch (e) { setError(errText(e)); } finally { setBusy(''); }
  }

  async function saveDeployment() {
    if (!ws || !profile || !profileDirty || !isSuperuser(ws.role) || busy) return;
    const slug = ws.slug;
    const id = ++seq.current;
    setBusy('profile'); setError(''); setNote(''); setConfirm(false);
    try {
      const saved = await api.saveDeploymentProfile(slug, profile as CustomerDeploymentConfig);
      if (id !== seq.current) return;
      if (saved.workspaceSlug !== slug) throw new Error('The service returned a different workspace.');
      reflectDeployment(saved); setLaunched(null); setWs(w => w ? { ...w, status: 'onboarding' } : w);
      setDigest({ matches: false }); setNote('Deployment saved. Review and approve the new configuration before launching.');
      try {
        const d = await api.workspace(slug);
        if (id !== seq.current) return;
        if (d.workspace.slug !== slug) throw new Error('The service returned a different workspace.');
        setWs(d.workspace); setGov(d.governance ?? []); setLimits(d.limitations ?? []);
        reflectDeployment(d.deployment);
        setDigest({ value: d.currentConfigurationDigest, matches: d.launchApprovalMatchesCurrentConfiguration });
        setRefreshError('');
      } catch (e) {
        if (id === seq.current) setRefreshError(`Profile saved, but approval details could not be refreshed: ${errText(e)}`);
      }
    } catch (e) { if (id === seq.current) setError(errText(e)); }
    finally { if (id === seq.current) setBusy(''); }
  }

  async function launch() {
    if (!ws || !confirm || profileDirty || (deployment?.configuration && !digest.value)) return;
    setBusy('launch'); setError('');
    try {
      const r = await api.launchWorkspace(ws.slug, { confirmLaunch: true, ...(deployment?.configuration ? { configurationDigest: digest.value } : {}) });
      setWs(r.workspace); setLaunched({ url: safeLaunchUrl(r.launchUrl, ws.slug), r });
      try { const d = await api.workspace(ws.slug); setGov(d.governance ?? []); setLimits(d.limitations ?? []); setDigest({ value: d.currentConfigurationDigest, matches: d.launchApprovalMatchesCurrentConfiguration }); setRefreshError(''); }
      catch (re) { setDigest({ matches: undefined }); setRefreshError(`Launch was recorded (receipt ${String(r.receipt.id)}), but governance and digest could not be refreshed: ${errText(re)}`); }
    } catch (e) { setError(errText(e)); } finally { setBusy(''); setConfirm(false); }
  }

  const set = (k: keyof BrandingForm) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: k === 'slug' ? e.target.value.toLowerCase() : e.target.value }));
  const canLaunch = !!ws && isSuperuser(ws.role);
  const canEdit = !ws || isSuperuser(ws.role);

  return <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-7 md:px-9 md:py-10">
    <div className="gp-forest-stage flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-5 text-slate-100 sm:p-7"><div>
      <p className="gp-forest-gold mb-2 font-mono text-[11px] uppercase tracking-[.2em]">White Label Workspaces</p>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Your branded workspace</h1>
      {ws && <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/governance?workspace=${encodeURIComponent(ws.slug)}`} className="inline-block rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" data-testid="workspace-governance-link">Open governance dashboard</Link>
        <Link href={`/setup?workspace=${encodeURIComponent(ws.slug)}`} className="inline-block rounded-md border px-4 py-2 text-sm" data-testid="workspace-setup-link">Set up {ws.name}</Link>
      </div>}
      <p className="mt-2 max-w-2xl text-sm text-slate-200">Name it, choose colors, save it, then launch it as a separate step. Name, tagline and colors may appear in the public partner directory; telemetry and private receipts stay access-controlled. Each account can own up to five self-service workspaces.</p></div>
      <button type="button" onClick={() => void session.signOut()} data-testid="button-launch-sign-out" className="text-sm text-slate-200 underline">Sign out</button></div>

    {note && <p role="status" data-testid="status-launch-note" className="rounded-lg border border-emerald-600/25 bg-emerald-500/10 p-3 text-sm">{note}</p>}
    {refreshError && <p role="alert" data-testid="error-refresh" className="rounded-lg border border-amber-600/30 bg-amber-500/10 p-3 text-sm">{refreshError}</p>}
    {error && <p role="alert" data-testid="error-launch" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

    {loading ? <div aria-label="Loading memberships" className="h-32 animate-pulse rounded-xl bg-muted" />
      : loadError ? <div className="rounded-xl border border-destructive/30 p-6"><p role="alert" data-testid="error-launch-directory" className="text-sm">{loadError}</p><button type="button" onClick={() => void loadMe()} className="mt-3 rounded-md border px-3 py-1.5 text-sm" data-testid="button-retry-directory">Retry</button></div>
      : <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Your workspaces</h2>
          {me?.memberships.length ? <ul className="space-y-2">{me.memberships.map(m => <li key={m.slug}><button type="button" data-testid={`button-open-${m.slug}`} onClick={() => void open(m.slug)} disabled={!!busy} className={`w-full rounded-lg border p-3 text-left text-sm ${ws?.slug === m.slug ? 'bg-secondary' : 'hover:bg-secondary/50'}`}><strong className="block truncate">{m.name || m.slug}</strong><span className="font-mono text-[11px] text-muted-foreground">/{m.slug} / {m.role} / {m.status}</span></button></li>)}</ul>
            : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground" data-testid="empty-memberships">No workspaces are authorized for this account yet. Create one to the right.</p>}
          <button type="button" disabled={!!busy} onClick={() => { setWs(null); setForm(blank); setError(''); setNote(''); setLaunched(null); reflectDeployment(undefined); seq.current++; }} data-testid="button-new-workspace" className="text-sm font-medium underline">Start a new workspace</button>
        </aside>

        <main className="min-w-0 space-y-8">
          <form onSubmit={ws ? save : create} className="grid gap-4 rounded-2xl border bg-card p-6 sm:grid-cols-2" data-testid="form-branding">
            <h2 className="text-lg font-semibold sm:col-span-2">{ws ? `Branding for /${ws.slug}` : 'Create workspace'}</h2>
            <label className="space-y-1 text-sm">Workspace name<input data-testid="input-ws-name" className={field} value={form.name} maxLength={160} required onChange={set('name')} /></label>
            <label className="space-y-1 text-sm">Slug<input data-testid="input-ws-slug" className={field} value={form.slug} maxLength={63} required disabled={!!ws} onChange={set('slug')} placeholder="organization-name" /></label>
            <label className="space-y-1 text-sm sm:col-span-2">Tagline<input data-testid="input-ws-tagline" className={field} value={form.tagline} maxLength={240} onChange={set('tagline')} /></label>
            {(['primaryColor', 'secondaryColor', 'backgroundColor'] as const).map(k => <label key={k} className="space-y-1 text-sm">{k === 'primaryColor' ? 'Primary' : k === 'secondaryColor' ? 'Secondary' : 'Background'}<span className="flex gap-2"><input type="color" aria-label={`${k} picker`} value={/^#[0-9a-f]{6}$/i.test(form[k]) ? form[k] : '#000000'} onChange={set(k)} className="h-10 w-12 rounded border" /><input data-testid={`input-ws-${k}`} className={field + ' font-mono'} value={form[k]} onChange={set(k)} maxLength={7} /></span></label>)}
            <div className="rounded-xl p-4 sm:col-span-2" style={{ background: form.backgroundColor, color: readableOn(form.backgroundColor) }} data-testid="preview-branding"><div className="rounded-lg p-4" style={{ background: form.primaryColor, color: readableOn(form.primaryColor) }}><strong>{form.name || 'Workspace name'}</strong><p className="text-xs opacity-80">{form.tagline || 'Tagline'}</p></div><div className="mt-2 h-1.5 w-20 rounded" style={{ background: form.secondaryColor }} /><p className="mt-2 text-[11px] opacity-70">Color preview only. This is not the launched workspace.</p></div>
            {!canEdit && <p className="text-sm text-destructive sm:col-span-2" data-testid="text-edit-denied">Your role ({String(ws?.role ?? 'unknown')}) cannot edit branding. Only a superuser can.</p>}
            <div className="sm:col-span-2"><button type="submit" data-testid={ws ? 'button-save-workspace' : 'button-create-workspace'} disabled={!!busy || !canEdit} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy === 'create' || busy === 'save' ? 'Saving' : ws ? 'Save branding' : 'Create workspace'}</button></div>
           </form>

           {ws && deployment && <DeploymentProfileEditor presets={deployment.presets} productNames={deployment.productNames}
             targetNames={deployment.targetNames} value={profile} onChange={p => { setProfile(p); setConfirm(false); }}
             disabled={!canEdit || (!!busy && busy !== 'profile')} loading={false} error="" onRetry={() => void open(ws.slug)}
             onSave={() => void saveDeployment()} busy={busy === 'profile'} dirty={profileDirty} />}
           {ws && profileDirty && <button type="button" disabled={!!busy} className="text-sm underline"
             onClick={() => setProfile(deployment?.configuration ?? null)}>Discard unsaved profile changes</button>}

          {ws && <section className="rounded-2xl border-2 border-accent/40 bg-card p-6" data-testid="section-launch">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Launch</h2><span className="font-mono text-xs" data-testid="status-workspace">{ws.status} / role {ws.role}</span></div>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground" data-testid="list-launch-scope">
              <li>Launching opens a persisted workspace inside this existing application.</li>
              <li>It does not install devices or publish another host.</li>
              <li>It does not acquire product licenses; licensed modules: {ws.licensedModules.length ? ws.licensedModules.join(', ') : 'none attached'}.</li>
              <li>It does not prove GP_RTOS native acceptance.</li>
            </ul>
            {!canLaunch && <p className="mt-3 text-sm text-destructive" data-testid="text-launch-denied">Your role ({String(ws.role ?? 'unknown')}) cannot launch this workspace.</p>}
            <p className="mt-3 text-xs font-mono break-all" data-testid="text-config-digest">{digest.value ? `Current configuration digest: ${digest.value}` : 'No configuration digest reported.'}</p>
            <p className="mt-1 text-sm" data-testid="status-approval-match">{digest.matches === true ? 'The recorded launch approval matches the current configuration.' : 'No launch approval matches the current configuration. Launch again to approve it.'}</p>
             <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" data-testid="checkbox-confirm-launch" checked={confirm} disabled={!canLaunch || !!busy || profileDirty || (!!deployment?.configuration && !digest.value)} onChange={e => setConfirm(e.target.checked)} className="mt-1" />I understand the limits above and confirm I want to launch {ws.name}.</label>
             <button type="button" data-testid="button-launch-workspace" onClick={() => void launch()} disabled={!canLaunch || !confirm || !!busy || profileDirty || (!!deployment?.configuration && !digest.value)} className="mt-4 rounded-lg bg-[#172a39] px-5 py-2.5 text-sm font-semibold text-[#f5f3e9] disabled:opacity-40">{busy === 'launch' ? 'Launching' : 'Launch workspace'}</button>
            {launched && <div className="mt-5 rounded-lg border bg-secondary/30 p-4 text-sm" data-testid="status-launched"><p>Launch recorded: receipt {String(launched.r.receipt.id)} at {new Date(launched.r.receipt.createdAt).toLocaleString()}. This is a persisted administrative audit entry, not cryptographic proof.</p>
              <a href={launched.url} data-testid="link-open-runtime" className="mt-3 inline-block rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">Open workspace</a></div>}
            {ws.status === 'active' && digest.matches === true && !launched && <a href={safeLaunchUrl(null, ws.slug)} data-testid="link-open-runtime-existing" className="mt-4 ml-3 inline-block text-sm underline">Open launched workspace</a>}
          </section>}

          {ws && <WorkspaceEvidence api={api} slug={ws.slug} governance={gov} limitations={limits} accent={ws.secondaryColor} />}
        </main>
      </div>}
  </div>;
}
