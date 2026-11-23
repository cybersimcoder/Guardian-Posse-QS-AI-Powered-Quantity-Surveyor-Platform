import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Lock, Mail, MessagesSquare, RefreshCw, Send, ShieldAlert, ShieldCheck, Trash2, Video } from 'lucide-react';
import type { CommsAction, CommsMessage, CommsProject, CommsView } from '@workspace/api-client-react';
import { createCustomerApi, useCustomerSession, type CustomerMe } from '@/lib/customer-api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { VideoRoom } from '@/components/communications/video-room';

const errorText = (cause: unknown) => cause instanceof Error ? cause.message : 'The request could not be completed. Try again.';
const when = (v: string) => v ? new Date(v).toLocaleString() : 'n/a';
const STATUS_TEXT: Record<string, string> = {
  draft: 'Draft (not sent)', reviewed: 'Reviewed (not sent)', dispatching: 'Dispatch outcome pending',
  provider_accepted: 'Accepted by Gmail (not proof of delivery)', sent: 'Sent in workspace', active: 'Video session active',
  ended: 'Video session ended', deleted: 'Deleted locally', failed: 'Provider rejected',
};
const emptyDraft = { id: '', channel: 'messenger' as 'messenger' | 'email' | 'video', recipient: '', subject: '', body: '', nonCui: false };

/** fixedWorkspace pins scope to one slug (customer runtime embed): no GP header, no workspace switching. */
export default function CommunicationsPage({ fixedWorkspace }: { fixedWorkspace?: string } = {}) {
  const session = useCustomerSession();
  if (!session.isLoaded) return <div aria-label="Loading Clerk session" className="mx-auto max-w-5xl space-y-4 p-8 animate-pulse"><div className="h-20 rounded-xl bg-muted" /><div className="h-60 rounded-xl bg-muted" /></div>;
  if (!session.isSignedIn || !session.userId) return <div className="mx-auto max-w-3xl p-6 md:p-12"><Card><CardContent className="py-12 text-center"><ShieldCheck className="mx-auto mb-4 h-9 w-9 text-accent" /><h1 className="text-2xl font-semibold">Verified Clerk sign-in required</h1><p className="mx-auto mt-3 max-w-lg text-sm text-muted-foreground">Project communications require your verified Clerk email and active workspace membership.</p><Button className="mt-6" data-testid="button-clerk-sign-in" onClick={session.needsVerification ? session.openUserProfile : session.openSignIn}>{session.needsVerification ? 'Verify email in Clerk profile' : 'Sign in with Clerk'}</Button></CardContent></Card></div>;
  return <CommsSession key={`${session.userId}|${fixedWorkspace ?? ''}`} fixedWorkspace={fixedWorkspace} />;
}

function CommsSession({ fixedWorkspace }: { fixedWorkspace?: string }) {
  const session = useCustomerSession();
  const api = useMemo(() => createCustomerApi(session), [session.userId, session.getToken, session.currentUserId]);
  const [directory, setDirectory] = useState<CustomerMe | null>(null);
  const [slug, setSlug] = useState('');
  const [projects, setProjects] = useState<{ projects: CommsProject[]; ownedProjects: CommsProject[] } | null>(null);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [view, setView] = useState<CommsView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewError, setViewError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [bindId, setBindId] = useState('');
  const [bindConfirm, setBindConfirm] = useState(false);
  const scope = useRef('');
  const viewReq = useRef(0);
  const projReq = useRef(0);

  const memberships = (directory?.memberships ?? []).filter(m => m.status === 'active');
  scope.current = `${session.userId}|${slug}|${projectId ?? ''}`;

  useEffect(() => {
    let live = true;
    setLoading(true);
    api.me().then(r => { if (!live) return; setDirectory(r); const active = (r.memberships ?? []).filter(m => m.status === 'active');
      const wanted = fixedWorkspace ?? new URLSearchParams(window.location.search).get('workspace') ?? '';
      const match = active.find(m => m.slug === wanted)?.slug;
      setSlug(fixedWorkspace ? (match ?? '') : (match ?? active[0]?.slug ?? '')); })
      .catch(c => { if (live) setError(errorText(c)); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [api, fixedWorkspace]);

  const loadProjects = useCallback(async () => {
    if (!slug) return;
    const id = ++projReq.current;
    try {
      const r = await api.communicationsProjects(slug);
      if (id !== projReq.current) return;
      setProjects(r); setError('');
      setProjectId(prev => r.projects.some(p => p.id === prev) ? prev : (r.projects[0]?.id ?? null));
    } catch (c) { if (id === projReq.current) { setProjects(null); setError(errorText(c)); } }
  }, [api, slug]);

  // Clearing scope: any workspace switch drops project, view and messages immediately.
  useEffect(() => { setProjects(null); setProjectId(null); setView(null); setViewError(''); setNotice(''); setBindId(''); setBindConfirm(false); void loadProjects(); }, [loadProjects]);

  const loadView = useCallback(async () => {
    if (!slug || projectId == null) return;
    const id = ++viewReq.current; const at = `${session.userId}|${slug}|${projectId}`;
    try {
      const r = await api.communications(slug, projectId);
      if (id !== viewReq.current || scope.current !== at) return;
      setView(r); setViewError('');
    } catch (c) { if (id === viewReq.current && scope.current === at) { setView(null); setViewError(errorText(c)); } }
  }, [api, slug, projectId, session.userId]);

  useEffect(() => {
    setView(null); setViewError('');
    if (projectId == null) return;
    void loadView();
    const t = setInterval(() => { void loadView(); }, 3000);
    return () => { clearInterval(t); viewReq.current++; };
  }, [loadView, projectId]);

  const act = useCallback(async (label: string, data: CommsAction, success?: string): Promise<CommsView | null> => {
    if (!slug || projectId == null) return null;
    const at = scope.current; setBusy(label); setNotice('');
    try {
      const r = await api.communicationsAction(slug, projectId, data);
      if (scope.current !== at) return null;
      viewReq.current++; setView(r); setViewError('');
      if (success) setNotice(success);
      return r;
    } catch (c) { if (scope.current === at) setNotice(`Not completed: ${errorText(c)}`); return null; }
    finally { if (scope.current === at) setBusy(''); }
  }, [api, slug, projectId]);

  async function bind() {
    if (!bindConfirm || !bindId) return;
    setBusy('bind'); const at = scope.current;
    try {
      const r = await api.bindCommunicationsProject(slug, Number(bindId));
      if (scope.current !== at) return;
      setNotice(r.bound ? 'Project bound to this workspace for NON-CUI communications.' : 'Project was not bound.');
      setBindId(''); setBindConfirm(false); await loadProjects();
      if (r.bound) setProjectId(Number(bindId));
    } catch (c) { if (scope.current === at) setNotice(`Not bound: ${errorText(c)}`); }
    finally { setBusy(''); }
  }

  if (loading) return <div aria-label="Loading workspaces" className="mx-auto max-w-6xl space-y-4 p-8 animate-pulse"><div className="h-24 rounded bg-muted" /><div className="h-72 rounded bg-muted" /></div>;

  const unbound = (projects?.ownedProjects ?? []).filter(o => !projects?.projects.some(p => p.id === o.id));

  return (
    <div className={fixedWorkspace ? 'space-y-6' : 'mx-auto max-w-6xl space-y-6 p-4 md:p-8'}>
      {fixedWorkspace ? <p className="text-xs text-muted-foreground" data-testid="text-embedded-scope">NON-CUI only. Nothing is sent without an exact-content review and a separate explicit send. Format or codec demonstrations are not communications.</p> : <header className="border-b pb-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent-border">Operational / NON-CUI only</p>
        <h1 className="mt-1 flex items-center gap-2 text-3xl font-semibold tracking-tight"><MessagesSquare className="h-7 w-7" />Project communications</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Real messages, owner-bound Gmail, and two-person video inside a bound project. Nothing is sent without an exact-content review followed by a separate, explicit send. Codec and format demonstrations elsewhere in the composer are not communications and never deliver anything.</p>
      </header>}

      {error && <ErrorBox text={error} onRetry={() => void loadProjects()} />}
      {fixedWorkspace && !slug ? <Empty title="No active membership in this workspace" text="Your verified account is not an active member of this workspace, so communications are unavailable here." /> : memberships.length === 0 ? <Empty title="No active workspace membership" text="Communications are scoped to an active customer workspace. Ask a workspace superuser to invite you." /> : (
        <section className={fixedWorkspace ? 'grid gap-4' : 'grid gap-4 md:grid-cols-[1fr_1fr]'}>
          {!fixedWorkspace && <div className="space-y-1.5">
            <Label htmlFor="select-workspace">Workspace</Label>
            <select id="select-workspace" data-testid="select-workspace" className="h-9 w-full rounded border bg-card px-2 text-sm" value={slug} onChange={e => setSlug(e.target.value)}>
              {memberships.map(m => <option key={m.slug} value={m.slug}>{m.name ?? m.slug} ({m.role})</option>)}
            </select>
          </div>}
          <div className="space-y-1.5">
            <Label htmlFor="select-project">Bound project</Label>
            <select id="select-project" data-testid="select-project" className="h-9 w-full rounded border bg-card px-2 text-sm" disabled={!projects?.projects.length} value={projectId ?? ''} onChange={e => setProjectId(Number(e.target.value))}>
              {!projects?.projects.length && <option value="">{projects ? 'No bound projects' : 'Loading projects'}</option>}
              {projects?.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        </section>
      )}

      {unbound.length > 0 && (
        <Card><CardHeader className="pb-2"><CardTitle className="text-base">Bind a project you own</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <select aria-label="Owned project" data-testid="select-bind-project" className="h-9 w-full rounded border bg-card px-2 text-sm md:w-80" value={bindId} onChange={e => setBindId(e.target.value)}>
              <option value="">Choose an owned project</option>
              {unbound.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" data-testid="checkbox-bind-noncui" checked={bindConfirm} onChange={e => setBindConfirm(e.target.checked)} className="mt-1" />I confirm this project's communications will contain NON-CUI content only.</label>
            <Button size="sm" data-testid="button-bind-project" disabled={!bindId || !bindConfirm || busy === 'bind'} onClick={bind}>Bind project</Button>
          </CardContent></Card>
      )}

      {notice && <p role="status" data-testid="text-notice" className="rounded border-l-4 border-accent bg-accent/10 px-3 py-2 text-sm">{notice}</p>}
      {viewError && <ErrorBox text={viewError} onRetry={() => void loadView()} />}
      {projectId != null && !view && !viewError && <div aria-label="Loading communications" className="h-64 animate-pulse rounded bg-muted" />}
      {view && <Workspace key={`${slug}|${projectId}`} view={view} busy={busy} act={act} />}
    </div>
  );
}

function Workspace({ view, busy, act }: { view: CommsView; busy: string; act: (label: string, data: CommsAction, success?: string) => Promise<CommsView | null> }) {
  const [selected, setSelected] = useState<string>('');
  const [draft, setDraft] = useState(emptyDraft);
  const isAdmin = view.role === 'superuser';
  const message = view.messages.find(m => m.id === selected) ?? null;
  const approvedRecipients = view.recipients.filter(r => r.approved);

  async function saveDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.nonCui) return;
    const r = await act('draft', { action: 'draft', ...(draft.id ? { id: draft.id } : {}), channel: draft.channel, recipient: draft.recipient, subject: draft.subject, body: draft.body, classification: 'NON_CUI', nonCuiConfirmed: true }, 'Draft saved. Nothing has been sent.');
    if (r) {
      const mine = r.messages.filter(m => m.author === r.email && m.status === 'draft');
      const saved = draft.id ? draft.id : mine[mine.length - 1]?.id;
      if (saved) setSelected(saved);
      setDraft(emptyDraft);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="outline" className="font-mono">{view.classification}</Badge>
        <span className="text-muted-foreground">Signed in as <span className="font-mono" data-testid="text-comms-email">{view.email}</span> / {view.role}</span>
        <span className="text-muted-foreground">Retention {view.days} days</span>
      </div>

      <section aria-label="Limits" className="rounded border border-destructive/30 bg-destructive/[0.04] p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><ShieldAlert className="h-4 w-4" />Known limits</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground" data-testid="list-limits">{view.limits.map(l => <li key={l}>{l}</li>)}</ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-4">
          <MessageList view={view} selected={selected} onSelect={setSelected} />
          <Gmail view={view} busy={busy} act={act} />
        </aside>
        <div className="space-y-6">
          {message ? <MessageDetail key={message.id} m={message} view={view} busy={busy} act={act} onEdit={() => setDraft({ id: message.id, channel: message.channel, recipient: message.recipient, subject: message.subject, body: message.body, nonCui: false })} onClose={() => setSelected('')} /> : null}
          {view.role !== 'viewer' && (
            <Card><CardHeader className="pb-2"><CardTitle className="text-base">{draft.id ? 'Edit draft' : 'New draft'}</CardTitle></CardHeader>
              <CardContent>
                {approvedRecipients.length === 0 ? <Empty title="No approved recipients" text={isAdmin ? 'Set exact domains in policy, then approve individual recipient emails below.' : 'A workspace superuser must approve recipients before drafting.'} /> : (
                  <form data-testid="form-draft" onSubmit={saveDraft} className="grid gap-3 md:grid-cols-2">
                    <div className="space-y-1"><Label htmlFor="draft-channel">Channel</Label>
                      <select id="draft-channel" data-testid="select-draft-channel" className="h-9 w-full rounded border bg-card px-2 text-sm" value={draft.channel} onChange={e => setDraft({ ...draft, channel: e.target.value as typeof draft.channel })}>
                        <option value="messenger">Workspace messenger</option><option value="email">Email via your Gmail</option><option value="video">Two-person video (10 min)</option>
                      </select></div>
                    <div className="space-y-1"><Label htmlFor="draft-recipient">Recipient</Label>
                      <select id="draft-recipient" data-testid="select-draft-recipient" required className="h-9 w-full rounded border bg-card px-2 text-sm" value={draft.recipient} onChange={e => setDraft({ ...draft, recipient: e.target.value })}>
                        <option value="">Choose approved recipient</option>{approvedRecipients.map(r => <option key={r.email} value={r.email}>{r.email}</option>)}
                      </select></div>
                    {draft.channel === 'messenger' && <p className="text-xs text-muted-foreground md:col-span-2">Internal messages require the recipient to hold active membership in this workspace.</p>}
                    <div className="space-y-1 md:col-span-2"><Label htmlFor="draft-subject">Subject</Label><Input id="draft-subject" data-testid="input-draft-subject" maxLength={200} value={draft.subject} onChange={e => setDraft({ ...draft, subject: e.target.value })} /></div>
                    <div className="space-y-1 md:col-span-2"><Label htmlFor="draft-body">Body</Label><textarea id="draft-body" data-testid="input-draft-body" maxLength={16000} rows={5} className="w-full rounded border bg-card p-2 text-sm" value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} /><p className="text-right font-mono text-[10px] text-muted-foreground">{draft.body.length}/16000</p></div>
                    <label className="flex items-start gap-2 text-sm md:col-span-2"><input type="checkbox" data-testid="checkbox-draft-noncui" checked={draft.nonCui} onChange={e => setDraft({ ...draft, nonCui: e.target.checked })} className="mt-1" />I attest this content is NON-CUI. Automated checks cannot catch every unmarked restricted document.</label>
                    <div className="flex gap-2 md:col-span-2">
                      <Button type="submit" data-testid="button-save-draft" disabled={!draft.nonCui || !draft.recipient || busy === 'draft'}>{draft.id ? 'Save changes' : 'Save draft'}</Button>
                      {draft.id && <Button type="button" variant="ghost" onClick={() => setDraft(emptyDraft)}>Cancel edit</Button>}
                    </div>
                  </form>)}
              </CardContent></Card>
          )}
          {isAdmin && <Policy view={view} busy={busy} act={act} />}
          {isAdmin && view.audit.length > 0 && (
            <Card><CardHeader className="pb-2"><CardTitle className="text-base">Audit (last 100)</CardTitle></CardHeader>
              <CardContent><ol className="max-h-56 space-y-1 overflow-auto font-mono text-[11px]">{[...view.audit].reverse().map(a => <li key={a.id} className="flex justify-between gap-3"><span>{a.action}</span><span className="text-muted-foreground">{when(a.at)}</span></li>)}</ol></CardContent></Card>
          )}
        </div>
      </div>
    </div>
  );
}

function MessageList({ view, selected, onSelect }: { view: CommsView; selected: string; onSelect: (id: string) => void }) {
  const icon = (c: string) => c === 'email' ? <Mail className="h-3.5 w-3.5" /> : c === 'video' ? <Video className="h-3.5 w-3.5" /> : <MessagesSquare className="h-3.5 w-3.5" />;
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="text-base">Messages <span className="font-mono text-xs text-muted-foreground">({view.messages.length})</span></CardTitle></CardHeader>
      <CardContent className="p-0">
        {view.messages.length === 0 ? <div className="p-4"><Empty title="No messages" text="Drafts you author and messages delivered to you appear here." /></div> : (
          <ul className="max-h-[420px] divide-y overflow-auto">{[...view.messages].reverse().map(m => (
            <li key={m.id}><button data-testid={`row-message-${m.id}`} onClick={() => onSelect(m.id)} className={`w-full px-4 py-2.5 text-left text-sm transition-colors hover:bg-muted ${selected === m.id ? 'bg-accent/10 border-l-2 border-accent' : ''}`}>
              <span className="flex items-center gap-1.5 font-medium">{icon(m.channel)}<span className="truncate">{m.subject || (m.status === 'deleted' ? '(deleted)' : '(no subject)')}</span>{m.author !== view.email && !m.read && <span className="ml-auto h-2 w-2 rounded-full bg-accent" aria-label="Unread" />}</span>
              <span className="block truncate text-xs text-muted-foreground">{m.author === view.email ? `To ${m.recipient}` : `From ${m.author}`} / {STATUS_TEXT[m.status] ?? m.status}</span>
            </button></li>))}</ul>)}
      </CardContent></Card>
  );
}

function MessageDetail({ m, view, busy, act, onEdit, onClose }: { m: CommsMessage; view: CommsView; busy: string; act: (l: string, d: CommsAction, s?: string) => Promise<CommsView | null>; onEdit: () => void; onClose: () => void }) {
  const isAuthor = m.author === view.email;
  const [reviewAuth, setReviewAuth] = useState(false);
  const [sendAuth, setSendAuth] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const reviewedCurrent = m.status === 'reviewed' && m.reviewedDigest === m.digest;
  useEffect(() => { setReviewAuth(false); setSendAuth(false); }, [m.digest]);
  const editable = isAuthor && (m.status === 'draft' || m.status === 'reviewed') && view.role !== 'viewer';

  return (
    <Card data-testid="panel-message-detail"><CardHeader className="flex-row items-start justify-between gap-3 pb-2">
      <div><CardTitle className="text-base">{m.subject || '(no subject)'}</CardTitle>
        <p className="mt-1 text-xs text-muted-foreground">{m.channel} / {isAuthor ? `to ${m.recipient}` : `from ${m.author}`} / expires {when(m.expiresAt)}</p></div>
      <div className="flex items-center gap-2"><Badge variant="outline" data-testid="status-message">{STATUS_TEXT[m.status] ?? m.status}</Badge><Button size="sm" variant="ghost" onClick={onClose}>Close</Button></div>
    </CardHeader>
    <CardContent className="space-y-4">
      {editable && <section aria-label="Exact content review" className="rounded border bg-muted/40 p-3">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Exact content as it will be sent</h4>
        <dl className="mt-2 grid grid-cols-[80px_1fr] gap-1 text-sm"><dt className="text-muted-foreground">To</dt><dd className="font-mono" data-testid="review-recipient">{m.recipient}</dd><dt className="text-muted-foreground">Channel</dt><dd>{m.channel}</dd><dt className="text-muted-foreground">Subject</dt><dd data-testid="review-subject">{m.subject}</dd></dl>
        <pre className="mt-2 whitespace-pre-wrap break-words rounded bg-card p-2 font-sans text-sm" data-testid="review-body">{m.body}</pre>
        <p className="mt-2 break-all font-mono text-[10px] text-muted-foreground">Digest {m.digest}</p>
      </section>}
      {!editable && m.status !== 'deleted' && <pre className="whitespace-pre-wrap break-words text-sm" data-testid="text-message-body">{m.body}</pre>}
      {m.providerResult && <p className="text-xs" data-testid="text-provider-result">Provider result: <span className="font-mono">{m.providerResult}</span></p>}

      {editable && <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded border p-3">
          <p className="text-xs font-semibold">Step 1: Review</p>
          <label className="flex items-start gap-2 text-xs"><input type="checkbox" data-testid="checkbox-review-authorize" checked={reviewAuth} onChange={e => setReviewAuth(e.target.checked)} className="mt-0.5" />I reviewed this exact content and recipient.</label>
          <Button size="sm" variant="outline" data-testid="button-review" disabled={!reviewAuth || busy === 'review'} onClick={() => act('review', { action: 'review', id: m.id, digest: m.digest, authorized: true }, 'Reviewed. Not sent. Sending is a separate step.')}><Eye className="mr-1.5 h-4 w-4" />Record review</Button>
          {reviewedCurrent && <p className="text-xs text-muted-foreground">Review matches current content.</p>}
          {m.status === 'reviewed' && !reviewedCurrent && <p className="text-xs text-destructive">Content or policy changed since review. Review again.</p>}
        </div>
        <div className="space-y-2 rounded border p-3">
          <p className="text-xs font-semibold">Step 2: Authorized send</p>
          {m.channel === 'email' && !view.connected && <p className="text-xs text-destructive">Connect your Gmail before sending email.</p>}
          <label className="flex items-start gap-2 text-xs"><input type="checkbox" data-testid="checkbox-send-authorize" disabled={!reviewedCurrent} checked={sendAuth} onChange={e => setSendAuth(e.target.checked)} className="mt-0.5" />I authorize sending exactly the reviewed content to {m.recipient}.</label>
          <Button size="sm" data-testid="button-send" disabled={!reviewedCurrent || !sendAuth || busy === 'send'} onClick={() => act('send', { action: 'send', id: m.id, digest: m.digest, authorized: true }, m.channel === 'video' ? 'Video session opened. Start your camera to publish the offer.' : m.channel === 'email' ? 'Handed to Gmail. Check the outcome with readback.' : 'Sent in workspace.')}><Send className="mr-1.5 h-4 w-4" />{m.channel === 'video' ? 'Open video session' : 'Send'}</Button>
        </div>
      </div>}

      <div className="flex flex-wrap gap-2">
        {editable && <Button size="sm" variant="outline" data-testid="button-edit-draft" onClick={onEdit}>Edit draft</Button>}
        {!isAuthor && !m.read && <Button size="sm" variant="outline" data-testid="button-mark-read" disabled={busy === 'read'} onClick={() => act('read', { action: 'read', id: m.id }, 'Marked read.')}>Mark read</Button>}
        {!isAuthor && m.read && <span className="text-xs text-muted-foreground">Read</span>}
        {isAuthor && m.channel === 'email' && m.status === 'provider_accepted' && <Button size="sm" variant="outline" data-testid="button-readback" disabled={busy === 'readback'} onClick={() => act('readback', { action: 'readback', id: m.id }, 'Readback completed. See provider result; it is not proof of external delivery.')}><RefreshCw className="mr-1.5 h-4 w-4" />Readback from Gmail</Button>}
        {isAuthor && m.status !== 'deleted' && m.status !== 'dispatching' && !confirmDelete && <Button size="sm" variant="ghost" className="text-destructive" data-testid="button-delete" onClick={() => setConfirmDelete(true)}><Trash2 className="mr-1.5 h-4 w-4" />Delete</Button>}
      </div>
      {confirmDelete && <div role="alertdialog" aria-label="Confirm deletion" className="rounded border border-destructive/40 bg-destructive/5 p-3 text-sm">
        <p>Local deletion does not recall delivered mail or erase provider copies, backups, or participant recordings.</p>
        <div className="mt-2 flex gap-2"><Button size="sm" variant="destructive" data-testid="button-confirm-delete" onClick={async () => { await act('delete', { action: 'delete', id: m.id }, 'Deleted locally.'); setConfirmDelete(false); }}>Delete locally</Button><Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Keep</Button></div>
      </div>}
      {m.channel === 'video' && (m.status === 'active' || m.status === 'ended') && (
        m.status === 'active'
          ? <VideoRoom message={m} isAuthor={isAuthor} onSignal={(type, sdp) => act('signal', { action: 'signal', id: m.id, signalType: type, sdp }, type === 'offer' ? 'Offer published.' : 'Answer published.')} onEnd={() => void act('end', { action: 'end', id: m.id }, 'Video session ended.')} />
          : <p className="text-xs text-muted-foreground">This session has ended. Create a new video draft to meet again.</p>)}
    </CardContent></Card>
  );
}

function Gmail({ view, busy, act }: { view: CommsView; busy: string; act: (l: string, d: CommsAction, s?: string) => Promise<CommsView | null> }) {
  const [ownerAuthorization, setOwnerAuthorization] = useState(false);
  useEffect(() => { setOwnerAuthorization(false); }, [view.email, view.connected]);
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Mail className="h-4 w-4" />Your Gmail</CardTitle></CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p data-testid="status-gmail">{view.connected ? 'Connected to your own mailbox.' : 'Not connected.'}</p>
        <p className="text-xs text-muted-foreground">Owner-bound: only you can send through it. Readback covers only messages you sent here; no inbox ingestion.</p>
        {!view.connected && <label className="flex items-start gap-2 text-xs"><input type="checkbox" data-testid="checkbox-gmail-authorize"
          checked={ownerAuthorization} onChange={e => setOwnerAuthorization(e.target.checked)} className="mt-0.5" />
          I authorize this project to connect my own configured mailbox. Each email still requires separate content and recipient authorization.</label>}
        {view.connected
          ? <Button size="sm" variant="outline" data-testid="button-gmail-disconnect" disabled={busy === 'disconnect'} onClick={() => act('disconnect', { action: 'disconnect' }, 'Gmail disconnected.')}>Disconnect</Button>
          : <Button size="sm" data-testid="button-gmail-connect" disabled={busy === 'connect' || !ownerAuthorization} onClick={() => act('connect', { action: 'connect', authorized: true }, 'Connect request processed. The status above reflects the server outcome.')}>Connect Gmail</Button>}
      </CardContent></Card>
  );
}

function Policy({ view, busy, act }: { view: CommsView; busy: string; act: (l: string, d: CommsAction, s?: string) => Promise<CommsView | null> }) {
  const [domains, setDomains] = useState(view.domains.join('\n'));
  const [days, setDays] = useState(String(view.days));
  const [email, setEmail] = useState('');
  const list = domains.split(/[\s,]+/).map(d => d.trim().toLowerCase()).filter(Boolean);
  const daysN = Number(days);
  const valid = list.length <= 20 && Number.isInteger(daysN) && daysN >= 1 && daysN <= 90;
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Lock className="h-4 w-4" />Superuser policy</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <form className="grid gap-3 md:grid-cols-[1fr_140px]" onSubmit={e => { e.preventDefault(); if (valid) void act('policy', { action: 'policy', domains: list, days: daysN }, 'Policy saved. Shorter retention also shortens existing records; prior reviews must be repeated.'); }}>
          <div className="space-y-1"><Label htmlFor="policy-domains">Exact recipient domains (max 20)</Label><textarea id="policy-domains" data-testid="input-policy-domains" rows={3} className="w-full rounded border bg-card p-2 font-mono text-sm" value={domains} onChange={e => setDomains(e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="policy-days">Retention days (1-90)</Label><Input id="policy-days" data-testid="input-policy-days" type="number" min={1} max={90} value={days} onChange={e => setDays(e.target.value)} /></div>
          <Button type="submit" size="sm" data-testid="button-save-policy" disabled={!valid || busy === 'policy'} className="w-fit">Save policy</Button>
        </form>
        <div>
          <p className="text-sm font-medium">Recipients</p>
          <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); void act('recipient', { action: 'recipient', email: email.trim().toLowerCase(), approved: true }, 'Recipient approved.').then(r => { if (r) setEmail(''); }); }}>
            <Input aria-label="Recipient email" data-testid="input-recipient-email" type="email" placeholder="name@approved-domain" value={email} onChange={e => setEmail(e.target.value)} />
            <Button type="submit" size="sm" data-testid="button-approve-recipient" disabled={!email || busy === 'recipient'}>Approve</Button>
          </form>
          {view.recipients.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">No recipients yet.</p> : <ul className="mt-2 divide-y rounded border">{view.recipients.map(r => (
            <li key={r.email} className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span className="font-mono">{r.email}</span>
              <span className="flex items-center gap-2"><Badge variant={r.approved ? 'default' : 'outline'}>{r.approved ? 'Approved' : 'Revoked'}</Badge>
                <Button size="sm" variant="ghost" data-testid={`button-toggle-recipient-${r.email}`} disabled={busy === 'recipient'} onClick={() => act('recipient', { action: 'recipient', email: r.email, approved: !r.approved }, r.approved ? 'Revoked. Active video sessions with this recipient were ended.' : 'Re-approved.')}>{r.approved ? 'Revoke' : 'Approve'}</Button></span></li>))}</ul>}
        </div>
      </CardContent></Card>
  );
}

function ErrorBox({ text, onRetry }: { text: string; onRetry: () => void }) {
  return <div role="alert" className="flex items-center justify-between gap-3 rounded border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm"><span data-testid="text-error">{text}</span><Button size="sm" variant="outline" data-testid="button-retry" onClick={onRetry}>Retry</Button></div>;
}
function Empty({ title, text }: { title: string; text: string }) {
  return <div className="rounded border border-dashed p-6 text-center"><p className="text-sm font-medium">{title}</p><p className="mt-1 text-xs text-muted-foreground">{text}</p></div>;
}
