import { workspaceActionLabel, workspaceTerminology } from '@/lib/workspace-copy';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearch } from 'wouter';
import { createCustomerApi, useCustomerSession, type CustomerMe, type WorkspaceDetail } from '@/lib/customer-api';
import { runtimePath, workspaceSlugFromSearch } from '@/lib/launch-logic';
import { GovernanceActivity, isAuthError } from '@/components/launch/governance-activity';

const errText = (e: unknown) => (e instanceof Error ? e.message : 'The request could not be completed.');
const DIRECTORY_POLL_MS = 30_000;

export default function GovernancePage() {
  const s = useCustomerSession();
  if (!s.isLoaded) return <div aria-label="Loading sign-in" className="mx-auto max-w-5xl animate-pulse space-y-4 p-8"><div className="h-20 rounded-xl bg-muted" /><div className="h-64 rounded-xl bg-muted" /></div>;
  if (!s.isSignedIn || !s.userId) return <div className="mx-auto max-w-2xl p-6 md:p-12" data-testid="governance-signin"><div className="rounded-2xl border bg-card p-10 text-center">
    <p className="font-mono text-[11px] uppercase tracking-[.2em] text-accent">Governance</p>
    <h1 className="mt-3 text-2xl font-semibold">{s.needsVerification ? 'Verify your email to continue' : 'Sign in to review your workspaces'}</h1>
    <p className="mx-auto mt-3 max-w-md text-sm text-muted-foreground">{s.needsVerification ? 'Your Clerk account email is not verified. Verify it in your profile, then return to this page.' : 'Workspace governance is tied to your verified Clerk identity. After signing in you stay on this page.'}</p>
    <button type="button" data-testid="button-governance-sign-in" onClick={s.needsVerification ? s.openUserProfile : s.openSignIn} className="mt-6 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">{s.needsVerification ? 'Open account profile' : 'Sign in'}</button>
    <p className="mt-3 text-xs text-muted-foreground">If nothing opens, the sign-in provider may be unavailable or not configured. Contact your administrator.</p></div></div>;
  return <GovernanceSession key={s.userId} />;
}

function GovernanceSession() {
  const session = useCustomerSession();
  const api = useMemo(() => createCustomerApi(session), [session.userId, session.getToken, session.currentUserId]);
  const slug = workspaceSlugFromSearch(useSearch());
  const [me, setMe] = useState<CustomerMe | null>(null);
  const [dirErr, setDirErr] = useState('');
  const [dirAt, setDirAt] = useState<Date | null>(null);
  const dirSeq = useRef(0);

  const loadMe = useCallback(async () => {
    const id = ++dirSeq.current;
    try {
      const r = await api.me();
      if (id !== dirSeq.current) return;
      setMe(r); setDirErr(''); setDirAt(new Date());
    } catch (e) {
      if (id !== dirSeq.current) return;
      if (isAuthError(e)) setMe(null);
      setDirErr(errText(e));
    }
  }, [api]);
  useEffect(() => {
    void loadMe();
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void loadMe(); }, DIRECTORY_POLL_MS);
    const f = () => void loadMe();
    window.addEventListener('focus', f);
    return () => { dirSeq.current++; window.clearInterval(t); window.removeEventListener('focus', f); };
  }, [loadMe]);

  const memberships = (me?.memberships ?? []).filter(m => m.status === 'active');
  const member = slug ? memberships.find(m => m.slug === slug) : undefined;

  return <div className="mx-auto w-full max-w-6xl space-y-7 px-4 py-7 md:px-9 md:py-10">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="mb-2 font-mono text-[11px] uppercase tracking-[.2em] text-accent">Governance / workspace operations</p>
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Governance dashboard</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Reopen a workspace and review its saved operations. Entries here are persisted administrative records from the workspace database. They are not certified evidence, installation proof or attestations.</p>
      </div>
      <button type="button" onClick={() => void session.signOut()} data-testid="button-governance-sign-out" className="text-sm text-muted-foreground underline">Sign out</button>
    </div>

    {dirErr && <div role="alert" data-testid="error-governance-directory" className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm ${me ? 'border-amber-600/30 bg-amber-500/10' : 'border-destructive/30 bg-destructive/5'}`}>
      <span>{me ? `Workspace list could not be refreshed and may be out of date: ${dirErr}` : dirErr}</span>
      <button type="button" onClick={() => void loadMe()} className="rounded-md border px-3 py-1 text-sm" data-testid="button-retry-directory">Retry</button></div>}

    {!me && !dirErr ? <div aria-label="Loading workspaces" className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]"><div className="h-48 animate-pulse rounded-xl bg-muted" /><div className="h-80 animate-pulse rounded-xl bg-muted" /></div>
      : me && <div className="grid gap-7 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-3" aria-label="Your workspaces">
          <div className="flex items-baseline justify-between">
            <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">Workspaces</h2>
            {dirAt && <span className="font-mono text-[10px] text-muted-foreground" data-testid="text-directory-synced">{dirAt.toLocaleTimeString()}</span>}
          </div>
          {memberships.length ? <ul className="space-y-1.5">{memberships.map(m => {
            const on = m.slug === slug;
            return <li key={m.slug}><Link href={`/governance?workspace=${encodeURIComponent(m.slug)}`} aria-current={on ? 'page' : undefined} data-testid={`link-governance-${m.slug}`}
              className={`block rounded-md border p-3 text-sm transition-colors ${on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-secondary/60'}`}>
              <strong className="block truncate">{m.name || m.slug}</strong>
              <span className={`font-mono text-[11px] ${on ? 'opacity-80' : 'text-muted-foreground'}`}>/{m.slug} / {m.role} / {m.status}</span></Link></li>;
          })}</ul>
            : <div className="rounded-lg border border-dashed p-4 text-sm" data-testid="empty-governance-memberships">
              <p className="text-muted-foreground">No workspaces are authorized for this account yet.</p>
              <Link href="/launch" className="mt-3 inline-block rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground" data-testid="link-create-workspace">Create a workspace</Link></div>}
        </aside>

        <main className="min-w-0">
          {!slug ? <div className="rounded-2xl border border-dashed bg-card p-10 text-center" data-testid="governance-no-selection">
              <h2 className="text-lg font-semibold">Select a workspace</h2>
              <p className="mt-2 text-sm text-muted-foreground">{memberships.length ? 'Choose one from the list. The address updates so you can bookmark it.' : 'Create a workspace first, then return here to review its operations.'}</p></div>
            : !member ? <div role="alert" className="rounded-2xl border border-destructive/30 bg-card p-8" data-testid="governance-not-member">
              <h2 className="text-lg font-semibold">No access to /{slug}</h2>
              <p className="mt-2 text-sm text-muted-foreground">This account has no membership for that workspace, or it no longer exists. Nothing was requested for it.</p></div>
            : <WorkspacePanel key={slug} api={api} slug={slug} fallbackName={member.name || slug} />}
        </main>
      </div>}
  </div>;
}

function WorkspacePanel({ api, slug, fallbackName }: { api: ReturnType<typeof createCustomerApi>; slug: string; fallbackName: string }) {
  const [detail, setDetail] = useState<WorkspaceDetail | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const load = useCallback(async () => {
    const id = ++seq.current; setLoading(true);
    try {
      const d = await api.workspace(slug);
      if (id !== seq.current) return;
      if (d.workspace.slug !== slug) throw new Error('The service returned a different workspace.');
      setDetail(d); setErr('');
    } catch (e) {
      if (id !== seq.current) return;
      if (isAuthError(e)) setDetail(null);
      setErr(errText(e));
    } finally { if (id === seq.current) setLoading(false); }
  }, [api, slug]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30_000);
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => { seq.current++; window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [load]);

  const ws = detail?.workspace;
  return <div className="space-y-6" data-testid={`governance-panel-${slug}`}>
    <section className="rounded-2xl border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {ws && <span aria-hidden className="h-3 w-3 shrink-0 rounded-sm" style={{ background: ws.primaryColor }} />}
            <h2 className="truncate text-xl font-semibold" data-testid="text-governance-name">{ws?.name ?? fallbackName}</h2>
          </div>
          <p className="mt-1 font-mono text-xs text-muted-foreground" data-testid="text-governance-status">/{slug}{ws ? ` / ${ws.status} / role ${ws.role}` : ''}</p>
          {ws?.tagline && <p className="mt-2 text-sm text-muted-foreground">{ws.tagline}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={runtimePath(slug)} data-testid="link-open-workspace" className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Open workspace</a>
          <Link href={`/setup?workspace=${encodeURIComponent(slug)}`} data-testid="link-governance-setup" className="rounded-md border px-4 py-2 text-sm">Setup</Link>
          <Link href={`/customer-access?workspace=${encodeURIComponent(slug)}`} data-testid="link-governance-access" className="rounded-md border px-4 py-2 text-sm">Access</Link>
          <button type="button" onClick={() => void load()} disabled={loading} data-testid="button-reload-workspace" className="rounded-md border px-3 py-2 text-sm disabled:opacity-50">{loading ? 'Loading' : 'Reload'}</button>
        </div>
      </div>
      {ws?.status !== 'active' && ws && <p className="mt-3 text-xs text-muted-foreground">This workspace is still onboarding. Opening it shows its current state; it has not been launched.</p>}
      {err && <p role="alert" data-testid="error-governance-workspace" className="mt-4 rounded-md border border-amber-600/30 bg-amber-500/10 p-3 text-sm">{detail ? `Showing last loaded details. ${err}` : err}</p>}
      {loading && !detail && <div aria-label="Loading workspace" className="mt-4 h-16 animate-pulse rounded bg-muted" />}
      {detail && <dl className="mt-5 grid gap-4 border-t pt-4 text-sm sm:grid-cols-3">
        <div><dt className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Launch approval</dt>
          <dd className="mt-1" data-testid="status-governance-approval">{detail.launchApprovalMatchesCurrentConfiguration === true ? 'Matches current configuration' : 'Does not match current configuration'}</dd></div>
        <div><dt className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Licensed modules</dt>
          <dd className="mt-1">{ws?.licensedModules.length ? ws.licensedModules.join(', ') : 'None attached'}</dd></div>
        <div className="min-w-0"><dt className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Configuration digest</dt>
          <dd className="mt-1 truncate font-mono text-xs" title={detail.currentConfigurationDigest} data-testid="text-governance-digest">{detail.currentConfigurationDigest ?? 'Not reported'}</dd></div>
      </dl>}
      {detail && detail.governance.length > 0 && <div className="mt-5 border-t pt-4">
        <h3 className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Recorded governance receipts</h3>
        <ul className="mt-2 space-y-1 text-sm" data-testid="list-governance-receipts">{detail.governance.slice(0, 8).map(g =>
          <li key={String(g.id)} className="flex flex-wrap justify-between gap-2"><span className="font-mono text-xs">{workspaceActionLabel(g.action)}{g.target ? ` / ${g.target}` : ''}</span><time className="text-xs text-muted-foreground" dateTime={g.createdAt}>{new Date(g.createdAt).toLocaleString()}</time></li>)}</ul>
        <p className="mt-2 text-xs text-muted-foreground">Administrative receipts stored by the service, not cryptographic proof.</p></div>}
      {detail && detail.limitations.length > 0 && <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-muted-foreground" data-testid="list-governance-limitations">{detail.limitations.map((l, i) => <li key={i}>{workspaceTerminology(l)}</li>)}</ul>}
    </section>

    {detail && <section className="rounded-2xl border bg-card p-6"><GovernanceActivity api={api} slug={slug} role={detail.workspace.role} /></section>}
  </div>;
}
