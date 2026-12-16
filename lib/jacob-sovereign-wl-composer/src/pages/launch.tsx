import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearch } from 'wouter';
import type { CustomerDeploymentConfig, CustomerDeploymentView } from '@workspace/api-client-react';
import { Cloud, Fingerprint, LockKeyhole, ShieldCheck, Users } from 'lucide-react';
import { createCustomerApi, useCustomerSession, type CustomerMe, type GovernanceRecord, type LaunchResult, type Workspace, type AppStoreBrandDetails } from '@/lib/customer-api';
import { isSuperuser, readableOn, safeLaunchUrl, validateBranding, workspaceSlugFromSearch, type BrandingForm } from '@/lib/launch-logic';
import { WorkspaceEvidence } from '@/components/launch/workspace-evidence';
import { DeploymentProfileEditor, type DeploymentProfileValue } from '@/components/launch/deployment-profile-editor';
import { SignedPresence } from '@/components/launch/signed-presence';
import { AppStoreBrandExport } from '@/components/launch/app-store-brand-export';

const errText = (e: unknown) => (e instanceof Error ? e.message : 'The request could not be completed.');
const blank: BrandingForm = { slug: '', name: '', tagline: '', primaryColor: '#0D1420', secondaryColor: '#0AA6F1', backgroundColor: '#F4F7FB' };
const field = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
const launchSteps = [
  { Icon: Users, label: 'Verify access', copy: 'Sign in with a verified email to create or open a workspace.', tone: '' },
  { Icon: Cloud, label: 'Set up the workspace', copy: 'Save its name, address and branding.', tone: '' },
  { Icon: ShieldCheck, label: 'Approve launch', copy: 'A superuser reviews and approves the saved configuration.', tone: 'dark:bg-amber-400/10 dark:text-amber-200' },
  { Icon: LockKeyhole, label: 'Open and check', copy: 'Open the workspace and review access and device evidence.', tone: 'dark:bg-orange-400/10 dark:text-orange-300' },
];

function LaunchHeading({ children }: { children?: React.ReactNode }) {
  return <header className="gp-forest-stage flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-5 text-slate-100 sm:p-7">
    <div>
      <p className="gp-forest-gold mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest"><Cloud size={16} aria-hidden="true" /> Cloud console</p>
      <h1 className="text-3xl font-bold tracking-tight text-white md:text-4xl" style={{ color: "#ffffff" }}>Governance WhiteLabel</h1>
      <p className="mt-3 max-w-2xl text-base text-slate-200">Create or resume a governance workspace, approve its configuration, and open it for authorized members. This console is separate from the CMMC White Label cloud tester product.</p>
    </div>
    {children}
  </header>;
}

function LaunchSteps({ current = 0 }: { current?: number }) {
  return <ol aria-label="Workspace onboarding" className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 xl:grid-cols-4">
    {launchSteps.map(({ Icon, label, copy, tone }, index) => <li key={label} aria-current={index === current ? 'step' : undefined} className={`flex gap-3 p-4 ${index === current ? 'bg-secondary' : 'bg-card'}`}>
      <span className={`grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-accent ${tone}`}><Icon size={18} aria-hidden="true" /></span>
      <div><p className="font-semibold">{index + 1}. {label}</p><p className="mt-1 text-sm text-foreground/85">{copy}</p>{index === current && <p className="mt-2 text-sm font-semibold text-accent">Current step</p>}</div>
    </li>)}
  </ol>;
}

function DataBoundary() {
  return <aside className="rounded-xl border border-accent/40 bg-card px-5 py-4" aria-label="Data handling policy">
    <p className="font-semibold">Non-CUI only. Do not submit CUI.</p>
    <p className="mt-1 text-sm text-foreground/85">Do not enter, message, email, or upload controlled unclassified information here. Dedicated email and enclave storage are being prepared. This console does not accept CUI or deploy into a FedRAMP-authorized boundary.</p>
    <p className="mt-2 text-sm" data-testid="nucleus-launch-guidance">For compression, open your existing workspace or create one, save the <strong>Nucleus Only</strong> profile, attach a separate Nucleus entitlement, then approve launch as a superuser. Open the launched workspace for data lossless, video lossless and video lossy operations where dependencies permit. No files are uploaded by visiting this page. <a href="/nucleus" className="underline">Modes, prerequisites and custody</a>.</p>
  </aside>;
}

export default function LaunchPage() {
  const s = useCustomerSession();
  if (!s.isLoaded) return <div aria-label="Loading sign-in" className="mx-auto max-w-4xl animate-pulse space-y-4 p-8"><div className="h-24 rounded-xl bg-muted" /><div className="h-64 rounded-xl bg-muted" /></div>;
  if (!s.isSignedIn || !s.userId) return <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-7 md:px-9 md:py-10" data-testid="launch-signin">
    <LaunchHeading />
    <LaunchSteps />
    <DataBoundary />
    <section className="rounded-xl border bg-card p-6 sm:p-8">
    <div className="grid size-11 place-items-center rounded-lg bg-secondary text-accent"><Fingerprint size={23} aria-hidden="true" /></div>
    <h2 className="mt-4 text-2xl font-semibold">{s.needsVerification ? 'Verify your email to continue' : 'Sign in to manage workspaces'}</h2>
    <p className="mt-3 max-w-lg text-sm text-muted-foreground">{s.needsVerification ? 'Verify your email in your account profile, then return here.' : 'Use your verified account to create a workspace or open one you’re authorized to manage.'}</p>
    <button type="button" data-testid="button-launch-sign-in" onClick={s.needsVerification ? s.openUserProfile : s.openSignIn} className="mt-6 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">{s.needsVerification ? 'Open account profile' : 'Sign in'}</button>
    <p className="mt-3 text-xs text-muted-foreground">If sign-in doesn’t open, contact your administrator.</p></section></div>;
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
  const [appStore, setAppStore] = useState<AppStoreBrandDetails | null>(null);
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
      reflectDeployment(d.deployment); setAppStore(d.appStore ?? null);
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
      setWs(r.workspace); setGov([]); setLimits([]); setDigest({ matches: false }); setConfirm(false); reflectDeployment(undefined); setAppStore(null);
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
        reflectDeployment(d.deployment); setAppStore(d.appStore ?? null);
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
        reflectDeployment(d.deployment); setAppStore(d.appStore ?? null);
        setDigest({ value: d.currentConfigurationDigest, matches: d.launchApprovalMatchesCurrentConfiguration });
        setRefreshError('');
      } catch (e) {
        if (id === seq.current) setRefreshError(`Profile saved, but approval details could not be refreshed: ${errText(e)}`);
      }
    } catch (e) { if (id === seq.current) setError(errText(e)); }
    finally { if (id === seq.current) setBusy(''); }
  }

  /**
   * Save App Store details for the open workspace. Bound to that workspace and
   * request generation like the deployment save: the busy lock blocks switching,
   * and any response that arrives after a switch is ignored. Returns the saved
   * details, or null when the response is stale.
   */
  async function saveAppStore(details: AppStoreBrandDetails): Promise<AppStoreBrandDetails | null> {
    if (!ws || !isSuperuser(ws.role) || busy) return null;
    const slug = ws.slug;
    const id = ++seq.current;
    setBusy('appstore'); setError(''); setNote(''); setConfirm(false);
    try {
      const saved = await api.saveAppStoreDetails(slug, details);
      if (id !== seq.current) return null;
      if (saved.workspace?.slug !== slug) throw new Error('The service returned a different workspace.');
      setAppStore(saved.appStore); setLaunched(null);
      setWs(w => w && w.slug === slug ? { ...w, status: 'onboarding' } : w); setDigest({ matches: false });
      setNote('App Store details saved. The workspace is back to onboarding; approve the current configuration in step 3 before exporting the brand file.');
      try {
        const d = await api.workspace(slug);
        if (id !== seq.current) return null;
        if (d.workspace.slug !== slug) throw new Error('The service returned a different workspace.');
        setWs(d.workspace); setGov(d.governance ?? []); setLimits(d.limitations ?? []);
        reflectDeployment(d.deployment); setAppStore(d.appStore ?? null);
        setDigest({ value: d.currentConfigurationDigest, matches: d.launchApprovalMatchesCurrentConfiguration });
        setRefreshError('');
      } catch (e) {
        if (id === seq.current) setRefreshError(`App Store details were saved, but approval details could not be refreshed: ${errText(e)}`);
      }
      return saved.appStore;
    } catch (e) {
      if (id !== seq.current) return null;
      throw e;
    } finally { if (id === seq.current) setBusy(''); }
  }

  async function launch() {
    if (!ws || !confirm || profileDirty || ((deployment?.configuration || appStore) && !digest.value)) return;
    setBusy('launch'); setError('');
    try {
      const r = await api.launchWorkspace(ws.slug, { confirmLaunch: true, ...(deployment?.configuration || appStore ? { configurationDigest: digest.value } : {}) });
      setWs(r.workspace); setLaunched({ url: safeLaunchUrl(r.launchUrl, ws.slug), r });
      try { const d = await api.workspace(ws.slug); setGov(d.governance ?? []); setLimits(d.limitations ?? []); setDigest({ value: d.currentConfigurationDigest, matches: d.launchApprovalMatchesCurrentConfiguration }); setRefreshError(''); }
      catch (re) { setDigest({ matches: undefined }); setRefreshError(`Launch was recorded (receipt ${String(r.receipt.id)}), but governance and digest could not be refreshed: ${errText(re)}`); }
    } catch (e) { setError(errText(e)); } finally { setBusy(''); setConfirm(false); }
  }

  const set = (k: keyof BrandingForm) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: k === 'slug' ? e.target.value.toLowerCase() : e.target.value }));
  const canLaunch = !!ws && isSuperuser(ws.role);
  const canEdit = !ws || isSuperuser(ws.role);

  return <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-7 md:px-9 md:py-10">
    <LaunchHeading><button type="button" onClick={() => void session.signOut()} data-testid="button-launch-sign-out" className="rounded-md border bg-card px-4 py-2 text-sm font-medium text-card-foreground hover:bg-secondary hover:text-secondary-foreground">Sign out</button></LaunchHeading>
    <LaunchSteps current={!ws ? 1 : ws.status === 'active' && digest.matches === true ? 3 : 2} />
    <DataBoundary />
    {note && <p role="status" data-testid="status-launch-note" className="rounded-lg border border-emerald-600/25 bg-emerald-500/10 p-3 text-sm">{note}</p>}
    {refreshError && <p role="alert" data-testid="error-refresh" className="rounded-lg border border-amber-600/30 bg-amber-500/10 p-3 text-sm">{refreshError}</p>}
    {error && <p role="alert" data-testid="error-launch" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

    {loading ? <div aria-label="Loading memberships" className="h-32 animate-pulse rounded-xl bg-muted" />
      : loadError ? <div className="rounded-xl border border-destructive/30 p-6"><p role="alert" data-testid="error-launch-directory" className="text-sm">{loadError}</p><button type="button" onClick={() => void loadMe()} className="mt-3 rounded-md border px-3 py-1.5 text-sm" data-testid="button-retry-directory">Retry</button></div>
      : <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Your workspaces</h2>
          {me?.memberships.length ? <ul className="space-y-2">{me.memberships.map(m => <li key={m.slug}><button type="button" data-testid={`button-open-${m.slug}`} onClick={() => void open(m.slug)} disabled={!!busy} className={`w-full rounded-lg border p-3 text-left text-sm ${ws?.slug === m.slug ? 'bg-secondary' : 'hover:bg-secondary/50'}`}><strong className="block truncate">{m.name || m.slug}</strong><span className="font-mono text-[11px] text-muted-foreground">/{m.slug} / {m.role} / {m.status}</span></button></li>)}</ul>
            : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground" data-testid="empty-memberships">This account doesn’t have access to a workspace yet. Use the form to create one.</p>}
          <button type="button" disabled={!!busy} onClick={() => { setWs(null); setForm(blank); setError(''); setNote(''); setLaunched(null); reflectDeployment(undefined); setAppStore(null); seq.current++; }} data-testid="button-new-workspace" className="text-sm font-medium underline">Start a new workspace</button>
        </aside>

        <div className="min-w-0 space-y-8">
          <form onSubmit={ws ? save : create} className="grid gap-4 rounded-2xl border bg-card p-6 sm:grid-cols-2" data-testid="form-branding">
            <h2 className="text-lg font-semibold sm:col-span-2">{ws ? `2. Workspace settings for /${ws.slug}` : '2. Create a workspace'}</h2>
            <p className="text-sm text-muted-foreground sm:col-span-2">Name, tagline, and colors may appear in the public partner directory. Telemetry and private receipts stay access-controlled. Each account can own up to five self-service workspaces.</p>
            <label className="space-y-1 text-sm">Workspace name<input data-testid="input-ws-name" className={field} value={form.name} maxLength={160} required onChange={set('name')} /></label>
            <label className="space-y-1 text-sm">Slug<input data-testid="input-ws-slug" className={field} value={form.slug} maxLength={63} required disabled={!!ws} onChange={set('slug')} placeholder="organization-name" /></label>
            <label className="space-y-1 text-sm sm:col-span-2">Tagline<input data-testid="input-ws-tagline" className={field} value={form.tagline} maxLength={240} onChange={set('tagline')} /></label>
            {(['primaryColor', 'secondaryColor', 'backgroundColor'] as const).map(k => <label key={k} className="space-y-1 text-sm">{k === 'primaryColor' ? 'Primary' : k === 'secondaryColor' ? 'Secondary' : 'Background'}<span className="flex gap-2"><input type="color" aria-label={`${k} picker`} value={/^#[0-9a-f]{6}$/i.test(form[k]) ? form[k] : '#000000'} onChange={set(k)} className="h-10 w-12 rounded border" /><input data-testid={`input-ws-${k}`} className={field + ' font-mono'} value={form[k]} onChange={set(k)} maxLength={7} /></span></label>)}
            <div className="rounded-xl p-4 sm:col-span-2" style={{ background: /^#[0-9a-f]{6}$/i.test(form.backgroundColor) ? form.backgroundColor : '#ffffff', color: readableOn(form.backgroundColor) }} data-testid="preview-branding"><div className="rounded-lg p-4" style={{ background: /^#[0-9a-f]{6}$/i.test(form.primaryColor) ? form.primaryColor : '#ffffff', color: readableOn(form.primaryColor) }}><strong>{form.name || 'Workspace name'}</strong><p className="text-xs">{form.tagline || 'Tagline'}</p></div><div className="mt-2 h-1.5 w-20 rounded" style={{ background: form.secondaryColor }} /><p className="mt-2 text-xs">Color preview only. This is not the launched workspace.</p></div>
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
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">3. Launch approval</h2><span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold" data-testid="status-workspace">{ws.status} · {ws.role}</span></div>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground" data-testid="list-launch-scope">
              <li>Launching activates the saved workspace in Guardian Posse Cloud.</li>
              <li>It does not provision a separate cloud server, publish a host, or install devices.</li>
              <li>It does not acquire product licenses; licensed modules: {ws.licensedModules.length ? ws.licensedModules.join(', ') : 'none attached'}.</li>
              <li>It does not prove GP_RTOS native acceptance.</li>
            </ul>
            {!canLaunch && <p className="mt-3 text-sm text-destructive" data-testid="text-launch-denied">Your role ({String(ws.role ?? 'unknown')}) cannot launch this workspace.</p>}
            <p className="mt-3 text-xs font-mono break-all" data-testid="text-config-digest">{digest.value ? `Current configuration digest: ${digest.value}` : 'No configuration digest reported.'}</p>
            <p className="mt-1 text-sm" data-testid="status-approval-match">{digest.matches === true ? 'The recorded launch approval matches the current configuration.' : 'No launch approval matches the current configuration. Launch again to approve it.'}</p>
            <label className="mt-4 flex items-start gap-2 text-sm"><input type="checkbox" data-testid="checkbox-confirm-launch" checked={confirm} disabled={!canLaunch || !!busy || profileDirty || ((!!deployment?.configuration || !!appStore) && !digest.value)} onChange={e => setConfirm(e.target.checked)} className="mt-1" />I understand the limits above and confirm I want to launch {ws.name}.</label>
            <button type="button" data-testid="button-launch-workspace" onClick={() => void launch()} disabled={!canLaunch || !confirm || !!busy || profileDirty || ((!!deployment?.configuration || !!appStore) && !digest.value)} className="mt-4 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy === 'launch' ? 'Launching' : 'Launch workspace'}</button>
            {launched && <div className="mt-5 rounded-lg border bg-secondary/30 p-4 text-sm" data-testid="status-launched"><p>Launch recorded: receipt {String(launched.r.receipt.id)} at {new Date(launched.r.receipt.createdAt).toLocaleString()}. This is a persisted administrative audit entry, not cryptographic proof.</p>
              <a href={launched.url} data-testid="link-open-runtime" className="mt-3 inline-block rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">Open workspace</a></div>}
            {ws.status === 'active' && digest.matches === true && !launched && <a href={safeLaunchUrl(null, ws.slug)} data-testid="link-open-runtime-existing" className="mt-4 ml-3 inline-block text-sm underline">Open launched workspace</a>}
          </section>}

          {ws && <AppStoreBrandExport key={`${ws.slug}:${digest.value ?? ''}:${ws.status}`} api={api} slug={ws.slug} role={ws.role}
            approved={ws.status === 'active' && digest.matches === true} saved={appStore} onSave={saveAppStore}
            locked={!!busy && busy !== 'appstore'} />}
          {ws && <section className="rounded-xl border bg-card p-5" aria-labelledby="workspace-next-steps">
            <h2 id="workspace-next-steps" className="text-lg font-semibold">4. Workspace follow-up</h2>
            <p className="mt-1 text-sm text-foreground/85">Review setup and receipts for {ws.name}. An approved launch does not install software or enroll devices.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/setup?workspace=${encodeURIComponent(ws.slug)}`} className="rounded-md border px-4 py-2 text-sm font-medium" data-testid="workspace-setup-link">Installation & receipts</Link>
              <Link href={`/governance?workspace=${encodeURIComponent(ws.slug)}`} className="rounded-md border px-4 py-2 text-sm font-medium" data-testid="workspace-governance-link">Governance dashboard</Link>
              {ws.status === 'active' && digest.matches === true && <Link href={`/communications?workspace=${encodeURIComponent(ws.slug)}`} className="rounded-md border px-4 py-2 text-sm font-medium">Secure Comms</Link>}
            </div>
          </section>}
          {ws && <WorkspaceEvidence api={api} slug={ws.slug} governance={gov} limitations={limits} accent={ws.secondaryColor} />}
        </div>
      </div>}
    <SignedPresence api={api} />
  </div>;
}
