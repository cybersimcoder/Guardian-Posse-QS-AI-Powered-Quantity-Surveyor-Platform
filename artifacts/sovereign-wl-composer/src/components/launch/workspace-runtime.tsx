import React, { type CSSProperties, useEffect, useMemo, useState } from 'react';
import { createCustomerApi, useCustomerSession, type WorkspaceDetail } from '@/lib/customer-api';
import { composerPath, readableOn, workspaceSlugFromSearch } from '@/lib/launch-logic';
import { WorkspaceEvidence } from './workspace-evidence';
import { GovernanceActivity } from './governance-activity';
import CommunicationsPage from '@/pages/communications';
import { DeploymentRuntimePanel } from './deployment-runtime-panel';
import { NucleusWorkspaceOperation } from './nucleus-workspace-operation';
import { HomeDeviceObservations } from './home-device-observations';

const shell = 'min-h-[100dvh] flex items-center justify-center p-6 bg-background text-foreground';
function Neutral({ title, body, action, testid }: { title: string; body: string; action?: { label: string; run: () => void }; testid: string }) {
  return <div className={shell}><div className="max-w-md text-center" data-testid={testid} role="status"><h1 className="text-2xl font-semibold">{title}</h1><p className="mt-3 text-sm text-muted-foreground">{body}</p>{action && <button type="button" data-testid="button-runtime-action" onClick={action.run} className="mt-6 rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">{action.label}</button>}</div></div>;
}

export default function WorkspaceRuntime({ search = typeof window !== 'undefined' ? window.location.search : '' }: { search?: string }) {
  const session = useCustomerSession();
  const slug = workspaceSlugFromSearch(search);
  if (!slug) return <Neutral testid="runtime-invalid" title="Workspace not specified" body="This address does not name a valid workspace. Use the link provided by your administrator." />;
  if (!session.isLoaded) return <Neutral testid="runtime-loading" title="Loading" body="Checking your sign-in." />;
  if (!session.isSignedIn || !session.userId) return <Neutral testid="runtime-signin" title={session.needsVerification ? 'Verify your email' : 'Sign in to continue'}
    body={session.needsVerification ? 'Your account email must be verified before this workspace can open.' : 'This workspace is available only to its authorized members. If the sign-in window does not open, contact your administrator.'}
    action={{ label: session.needsVerification ? 'Open account profile' : 'Sign in', run: session.needsVerification ? session.openUserProfile : session.openSignIn }} />;
  return <RuntimeSession key={`${session.userId}:${slug}`} slug={slug} />;
}

function RuntimeSession({ slug }: { slug: string }) {
  const session = useCustomerSession();
  const api = useMemo(() => createCustomerApi(session), [session.userId, session.getToken, session.currentUserId]);
  const [state, setState] = useState<{ s: 'loading' } | { s: 'denied' } | { s: 'error'; m: string } | { s: 'ok'; d: WorkspaceDetail }>({ s: 'loading' });
  const [tick, setTick] = useState(0);
  const [logoUrl, setLogoUrl] = useState<string>();
  const hasNucleus = state.s === 'ok' && state.d.deployment?.configuration?.products.includes('nucleus');
  useEffect(() => {
    if (!hasNucleus) return;
    let active = true, url: string | undefined;
    void api.logo(slug).then(blob => {
      if (active) { url = URL.createObjectURL(blob); setLogoUrl(url); }
    }).catch(() => {});
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [api, slug, hasNucleus]);
  useEffect(() => {
    let off = false, pending = false; setState({ s: 'loading' });
    const refresh = () => {
      if (off || pending) return;
      pending = true;
      api.workspace(slug).then(d => { if (!off) setState(d?.workspace?.slug === slug ? { s: 'ok', d } : { s: 'error', m: 'The service returned a workspace that does not match this address.' }); })
        .catch((e: any) => { if (!off) setState(e?.status === 401 || e?.status === 403 || e?.status === 404 ? { s: 'denied' } : { s: 'error', m: e?.message ?? 'Request failed.' }); })
        .finally(() => { pending = false; });
    };
    refresh();
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 30_000);
    window.addEventListener('focus', refresh);
    return () => { off = true; window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [api, slug, tick]);
  if (state.s === 'loading') return <div className={shell} aria-label="Loading workspace"><div className="h-24 w-72 animate-pulse rounded-xl bg-muted" /></div>;
  if (state.s === 'denied') return <Neutral testid="runtime-denied" title="Access not available" body="This account is not authorized for this workspace, or the workspace does not exist. Sign in with a different account or ask your administrator." action={{ label: 'Sign out', run: () => void session.signOut() }} />;
  if (state.s === 'error') return <Neutral testid="runtime-error" title="Workspace could not be opened" body={state.m} action={{ label: 'Retry', run: () => setTick(t => t + 1) }} />;
  const w = state.d.workspace;
  const deployment = state.d.deployment;
  const scope = deployment?.configuration;
  const nucleus = deployment?.products.find(p => p.id === 'nucleus');
  const console = <NucleusWorkspaceOperation api={api} slug={slug} name={w.name} accent={w.secondaryColor} logoUrl={logoUrl} />;
  if (scope?.profileId === 'nucleus') return <div className="min-h-[100dvh]" style={{ background: w.backgroundColor, color: readableOn(w.backgroundColor) }} data-testid="runtime-workspace">
    <title>{w.name} · Nucleus Compression</title>
    <header className="border-b border-current/20 px-5 py-3 sm:px-10" style={{ background: w.primaryColor, color: readableOn(w.primaryColor) }}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold" data-testid="text-runtime-name">{w.name}</h1>
        <div className="flex items-center gap-5 text-sm">
          {w.role === 'superuser' && <a className="underline" href={composerPath('launch', slug)}>Launch settings</a>}
          <button type="button" className="min-h-11 underline" onClick={() => void session.signOut()}>Sign out</button>
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-3 py-5 sm:px-8 sm:py-8">
      {deployment?.approved && nucleus?.canOpen ? console : <section className="rounded-xl bg-white p-6 text-slate-900">
        <h2 className="text-xl font-semibold">Nucleus compression is not available</h2>
        <p className="mt-2 text-sm">An active Nucleus license, current launch approval, and workspace operator access are required. Ask your workspace administrator to check the launch settings.</p>
      </section>}
    </main>
  </div>;
  const evidence = <WorkspaceEvidence api={api} slug={slug} governance={state.d.governance ?? []} limitations={state.d.limitations ?? []} accent={w.secondaryColor} />;
  return <div className="workspace-runtime min-h-[calc(100dvh-3.25rem)]" style={{ '--workspace-background': w.backgroundColor } as CSSProperties} data-testid="runtime-workspace">
    <title>{w.name}</title>
    <header className="px-6 py-10 md:px-12" style={{ background: w.primaryColor, color: readableOn(w.primaryColor) }}>
      <div className="mx-auto max-w-5xl"><p className="font-mono text-[11px] uppercase tracking-[.2em]">{w.status === 'active' ? 'Active workspace' : 'Onboarding'} / {w.role}</p>
        <h1 className="mt-3 text-3xl font-semibold md:text-5xl" data-testid="text-runtime-name">{w.name}</h1>
        {w.tagline && <p className="mt-3 max-w-xl opacity-90" data-testid="text-runtime-tagline">{w.tagline}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-3"><span className="h-1.5 w-16 rounded" style={{ background: w.secondaryColor }} />{!scope && <a href={composerPath('governance', slug)} data-testid="link-runtime-governance" className="rounded border border-current px-3 py-2 text-sm">Governance dashboard</a>}<button type="button" onClick={() => void session.signOut()} data-testid="button-runtime-signout" className="min-h-11 text-sm underline">Sign out</button></div></div>
    </header>
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 md:px-12">
      {scope && deployment ? <DeploymentRuntimePanel key={state.d.currentConfigurationDigest}
        profileName={deployment.presets.find(p => p.id === scope.profileId)?.name ?? scope.profileId}
        targets={scope.targets.map(id => deployment.targetNames[id] ?? id)}
        approved={deployment.approved} accent={w.secondaryColor}
        initialProduct={scope.profileId === 'home' ? 'home-monitoring' : undefined}
        editHref={composerPath('launch', slug)} products={deployment.products.map(p => ({ ...p, content:
          p.id === 'nucleus' ? console :
          p.id === 'communications' ? <CommunicationsPage fixedWorkspace={slug} /> :
          p.id === 'governance' ? <GovernanceActivity api={api} slug={slug} role={w.role} /> :
          p.id === 'home-monitoring' ? <HomeDeviceObservations api={api} slug={slug} /> :
          p.id === 'evidence' ? evidence :
          p.id === 'projects' || p.id === 'calculators' ? <NuclearProductHandoff product={p.id} /> : undefined,
        }))} /> : <>
      <section className="rounded-xl border border-border bg-card p-5 text-foreground"><h2 className="text-lg font-semibold">Licensed modules</h2>
        {w.licensedModules.length ? <ul className="mt-2 flex flex-wrap gap-2" data-testid="list-licensed-modules">{w.licensedModules.map(m => <li key={m} className="rounded-full border px-3 py-1 text-xs" style={{ borderColor: w.secondaryColor }}>{m}</li>)}</ul> : <p className="mt-2 text-sm opacity-80" data-testid="empty-modules">No product licenses are attached to this workspace.</p>}</section>
      <section className="rounded-xl border border-border bg-card p-5" data-testid="runtime-config-state"><h2 className="text-lg font-semibold">Configuration state</h2>
        <p className="mt-2 break-all font-mono text-xs" data-testid="text-runtime-digest">{state.d.currentConfigurationDigest ? `Current configuration digest: ${state.d.currentConfigurationDigest}` : 'No configuration digest reported.'}</p>
        <p className="mt-1 text-sm" data-testid="status-runtime-approval">{state.d.launchApprovalMatchesCurrentConfiguration === true ? 'The recorded launch approval matches the current configuration.' : 'No launch approval matches the current configuration; branding or licensing has changed or was never approved. An administrator must launch again.'}</p></section>
      <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground" data-testid="text-runtime-products">Cloud workspace view. <a href="/products" className="font-medium text-accent underline">Open the product catalogue for GP_RTOS and separately licensed capabilities.</a></p>
      {evidence}
      <RuntimeCommunications slug={slug} accent={w.secondaryColor} />
      <section className="rounded-xl border border-border bg-card p-5 text-foreground">
        <GovernanceActivity api={api} slug={slug} role={w.role} />
      </section>
      </>}
    </main>
  </div>;
}

function NuclearProductHandoff({ product }: { product: 'projects' | 'calculators' }) {
  const projects = product === 'projects';
  return <div className="space-y-2">
    <p className="text-sm">Opens an existing application on this host. Its own sign-in and project permissions still apply. The deployment does not transfer projects, inputs, or evidence to the customer workspace.</p>
    <a className="inline-flex min-h-11 items-center rounded-md border border-current px-4 text-sm font-semibold"
      href={projects ? '/dashboard' : '/kojie-tools/nuclear-suite'}>{projects ? 'Open Guardian QS projects' : 'Open nuclear calculator suite'}</a>
  </div>;
}

/** Brand-preserving, slug-pinned communications. Closing unmounts it, which stops polling, peer connections and camera tracks. */
function RuntimeCommunications({ slug, accent }: { slug: string; accent: string }) {
  const [open, setOpen] = useState(false);
  return <section className="rounded-xl border border-border bg-card p-5 text-foreground" style={{ borderTopColor: accent, borderTopWidth: 3 }}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Project communications</h2><p className="text-sm opacity-80">Messages, your own Gmail, and two-person video for this workspace's bound projects.</p></div>
      <button type="button" data-testid="button-runtime-comms-toggle" aria-expanded={open} aria-controls="runtime-comms" onClick={() => setOpen(v => !v)} className="rounded-md border border-current px-4 py-2 text-sm font-semibold">{open ? 'Close communications' : 'Open communications'}</button>
    </div>
    {open && <div id="runtime-comms" className="mt-5"><CommunicationsPage fixedWorkspace={slug} /></div>}
  </section>;
}
