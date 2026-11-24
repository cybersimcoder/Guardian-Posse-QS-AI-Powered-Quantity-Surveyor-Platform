import { workspaceActionLabel } from '@/lib/workspace-copy';
import React, { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CustomerApiError, useCustomerSession, type AuditEvent, type createCustomerApi } from '@/lib/customer-api';
import { isSuperuser } from '@/lib/launch-logic';

type Api = ReturnType<typeof createCustomerApi>;
export type GovernanceActivityProps = { api: Api; slug: string; role: string };

const POLL_MS = 15_000;
export const NOTE_MAX = 2000;
const errText = (e: unknown) => (e instanceof Error ? e.message : 'The request could not be completed.');
/** 401/403 mean this identity may no longer see private rows; anything else is an availability problem. */
export const isAuthError = (e: unknown) => e instanceof CustomerApiError && [401, 403, 404].includes(e.status);

/** Merge pages by id, newest first, no duplicates. */
export function mergeEvents(current: AuditEvent[], incoming: AuditEvent[]): AuditEvent[] {
  const byId = new Map<number, AuditEvent>();
  for (const e of current) byId.set(e.id, e);
  for (const e of incoming) byId.set(e.id, e);
  return [...byId.values()].sort((a, b) => b.id - a.id);
}

const fmt = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(); };
const summarize = (d: Record<string, unknown>) => {
  try { const s = JSON.stringify(d); return s === '{}' ? '' : s; } catch { return ''; }
};

export function GovernanceActivity({ api, slug, role }: GovernanceActivityProps) {
  const session = useCustomerSession();
  const allowed = isSuperuser(role);
  if (!allowed) {
    return <section className="rounded-md border border-dashed p-5 text-sm" data-testid="governance-activity-restricted" aria-labelledby="ga-restricted">
      <h2 id="ga-restricted" className="font-semibold">Administrative activity is restricted</h2>
      <p className="mt-2 opacity-75">Your role ({role || 'unknown'}) can use this workspace, but the administrative log is visible only to workspace superusers. No log entries were requested for this account. Ask a superuser if you need a record of a change.</p>
    </section>;
  }
  return <ActivityLog key={`${session.userId}:${slug}`} api={api} slug={slug} />;
}
export default GovernanceActivity;

type Sync = { state: 'idle' | 'loading' | 'ok' | 'stale' | 'denied'; error: string; at: Date | null };

function ActivityLog({ api, slug }: { api: Api; slug: string }) {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [olderLoaded, setOlderLoaded] = useState(false);
  const [sync, setSync] = useState<Sync>({ state: 'loading', error: '', at: null });
  const [olderBusy, setOlderBusy] = useState(false);
  const [olderErr, setOlderErr] = useState('');
  const [query, setQuery] = useState('');
  const [action, setAction] = useState('');
  const [note, setNote] = useState('');
  const [save, setSave] = useState<{ state: 'idle' | 'saving' | 'saved' | 'error'; msg: string }>({ state: 'idle', msg: '' });
  const gen = useRef(0); // invalidated on unmount / scope change
  const latestSeq = useRef(0);
  const olderRef = useRef(false);
  const savingRef = useRef(false);
  const olderBusyRef = useRef(false);
  const rowsRef = useRef<AuditEvent[]>([]);
  olderRef.current = olderLoaded;
  rowsRef.current = events;
  const deny = useCallback((e: unknown) => {
    // Invalidate every in-flight page, not only the most recent refresh.
    gen.current++; latestSeq.current++;
    setEvents([]); setCursor(null); setOlderLoaded(false); olderRef.current = false;
    setOlderBusy(false); olderBusyRef.current = false; setOlderErr('');
    setSave({ state: 'error', msg: 'Workspace access changed. Refresh to recheck access before saving.' });
    setSync({ state: 'denied', error: errText(e), at: null });
  }, []);

  const refresh = useCallback(async () => {
    const g = gen.current; const id = ++latestSeq.current;
    setSync(s => ({ ...s, state: s.at ? s.state : 'loading' }));
    try {
      const page = await api.audit(slug);
      if (g !== gen.current || id !== latestSeq.current) return;
      const known = new Set(rowsRef.current.map(e => e.id));
      const gap = known.size > 0 && page.events.length > 0 && !page.events.some(e => known.has(e.id));
      if (gap) {
        // More than a page arrived between polls. Restart pagination rather than
        // silently skipping the intervening rows in a merged historical view.
        setEvents(page.events); setOlderLoaded(false); olderRef.current = false;
        setCursor(page.nextBeforeId);
      } else {
        setEvents(cur => mergeEvents(cur, page.events));
        if (!olderRef.current) setCursor(page.nextBeforeId);
      }
      setSync({ state: 'ok', error: '', at: new Date() });
    } catch (e) {
      if (g !== gen.current || id !== latestSeq.current) return;
      if (isAuthError(e)) deny(e);
      else setSync(s => ({ ...s, state: 'stale', error: errText(e) }));
    }
  }, [api, slug, deny]);

  useEffect(() => {
    ++gen.current;
    void refresh();
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, POLL_MS);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => { window.clearInterval(t); window.removeEventListener('focus', onFocus); gen.current++; };
  }, [refresh]);

  async function loadOlder() {
    if (cursor == null || olderBusyRef.current || sync.state === 'denied') return;
    const g = gen.current; olderBusyRef.current = true; setOlderBusy(true); setOlderErr('');
    try {
      const page = await api.audit(slug, cursor);
      if (g !== gen.current) return;
      setEvents(cur => mergeEvents(cur, page.events)); setCursor(page.nextBeforeId); setOlderLoaded(true);
    } catch (e) {
      if (g !== gen.current) return;
      if (isAuthError(e)) deny(e);
      else setOlderErr(errText(e));
    } finally { if (g === gen.current) { setOlderBusy(false); olderBusyRef.current = false; } }
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (savingRef.current || sync.state === 'denied') return;
    const text = note.trim();
    if (!text) { setSave({ state: 'error', msg: 'Write a note before saving.' }); return; }
    if (text.length > NOTE_MAX) { setSave({ state: 'error', msg: `Notes are limited to ${NOTE_MAX} characters.` }); return; }
    const g = gen.current; savingRef.current = true; setSave({ state: 'saving', msg: '' });
    try {
      const r = await api.addGovernanceNote(slug, text);
      if (g !== gen.current) return;
      setNote('');
      setSave({ state: 'saved', msg: `Saved to the administrative log as entry ${String(r.receipt.id)} at ${fmt(r.receipt.createdAt)}.` });
      void refresh();
    } catch (e) {
      if (g !== gen.current) return;
      if (isAuthError(e)) deny(e);
      setSave({ state: 'error', msg: `Save was not confirmed. ${errText(e)} Your draft is kept here. Refresh the log before submitting again to avoid a duplicate if the response was lost.` });
    } finally { savingRef.current = false; }
  }

  const actions = useMemo(() => [...new Set(events.map(e => e.action))].sort(), [events]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter(e => (!action || e.action === action) &&
      (!q || [e.actor, e.action, workspaceActionLabel(e.action), e.target ?? '', summarize(e.details)].some(v => v.toLowerCase().includes(q))));
  }, [events, query, action]);
  const trimmed = note.trim().length;

  return <section className="space-y-4" data-testid="governance-activity" aria-labelledby="ga-title">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id="ga-title" className="text-lg font-semibold">Administrative log</h2>
        <p className="text-xs opacity-70">Append-only record of workspace operations. Administrative entries, not certified or cryptographic evidence.</p>
      </div>
      <div className="flex items-center gap-3 text-xs">
        <span data-testid="status-audit-sync" role="status" aria-live="polite" className="font-mono">
          {sync.state === 'loading' ? 'Syncing'
            : sync.state === 'denied' ? 'Access refused'
            : sync.at ? `${sync.state === 'stale' ? 'Stale since' : 'Synced'} ${sync.at.toLocaleTimeString()}` : 'Not synced'}
        </span>
        <button type="button" onClick={() => void refresh()} data-testid="button-audit-refresh" className="rounded border px-3 py-1.5">Refresh</button>
      </div>
    </header>

    {sync.state === 'stale' && <p role="alert" data-testid="error-audit-stale" className="rounded border border-amber-600/40 bg-amber-500/10 p-3 text-sm">
      Could not refresh: {sync.error} {events.length ? 'Rows below are from the last successful sync and may be out of date.' : ''} Retrying every 15 seconds.</p>}
    {sync.state === 'denied' && <p role="alert" data-testid="error-audit-denied" className="rounded border border-destructive/40 bg-destructive/5 p-3 text-sm">
      {sync.error} Previously loaded entries were cleared from this screen.</p>}

    <form onSubmit={submit} className="space-y-2 rounded-md border p-4" data-testid="form-governance-note">
      <label htmlFor={`ga-note-${slug}`} className="text-sm font-medium">Add an administrative note</label>
      <textarea id={`ga-note-${slug}`} data-testid="input-governance-note" value={note} rows={3}
        onChange={e => { setNote(e.target.value); if (save.state !== 'saving') setSave({ state: 'idle', msg: '' }); }}
        disabled={save.state === 'saving' || sync.state === 'denied'}
        className="w-full rounded border bg-transparent p-2 text-sm" aria-describedby={`ga-note-help-${slug}`} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span id={`ga-note-help-${slug}`} className={trimmed > NOTE_MAX ? 'text-destructive' : 'opacity-70'}>
          {trimmed}/{NOTE_MAX}. {note && save.state !== 'saving' ? 'Draft only, not saved until you submit.' : 'Notes cannot be edited or deleted once saved.'}
        </span>
        <button type="submit" data-testid="button-save-governance-note" disabled={save.state === 'saving' || !trimmed || trimmed > NOTE_MAX || sync.state === 'denied'}
          className="rounded bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-40">
          {save.state === 'saving' ? 'Saving' : 'Save note'}</button>
      </div>
      {save.msg && <p role={save.state === 'error' ? 'alert' : 'status'} data-testid={`status-note-${save.state}`}
        className={`text-sm ${save.state === 'error' ? 'text-destructive' : ''}`}>{save.msg}</p>}
    </form>

    <div className="flex flex-wrap gap-2">
      <input type="search" aria-label="Filter loaded entries" placeholder="Filter loaded entries" value={query} onChange={e => setQuery(e.target.value)}
        data-testid="input-audit-filter" className="h-9 min-w-0 flex-1 rounded border bg-transparent px-3 text-sm" />
      <select aria-label="Filter by action" value={action} onChange={e => setAction(e.target.value)} data-testid="select-audit-action"
        className="h-9 rounded border bg-transparent px-2 text-sm">
        <option value="">All actions</option>
        {actions.map(a => <option key={a} value={a}>{workspaceActionLabel(a)}</option>)}
      </select>
    </div>
    <p className="text-xs opacity-70" data-testid="text-audit-count">Showing {shown.length} of {events.length} loaded entries. Filters apply to loaded entries only.</p>

    {sync.state === 'loading' && !events.length
      ? <div aria-label="Loading administrative log" className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="h-12 animate-pulse rounded bg-current opacity-10" />)}</div>
      : !events.length ? sync.state === 'ok' && <p className="rounded border border-dashed p-5 text-center text-sm opacity-75" data-testid="empty-audit">No administrative entries have been recorded for this workspace yet.</p>
      : !shown.length ? <p className="rounded border border-dashed p-5 text-center text-sm opacity-75" data-testid="empty-audit-filtered">No loaded entries match these filters.</p>
      : <ol className={`divide-y rounded-md border ${sync.state === 'stale' ? 'opacity-70' : ''}`} data-testid="list-audit">
        {shown.map(e => { const n = typeof e.details?.note === 'string' ? e.details.note : ''; const d = n ? '' : summarize(e.details); return <li key={e.id} className="grid gap-1 p-3 text-sm sm:grid-cols-[11rem_minmax(0,1fr)]" data-testid={`row-audit-${e.id}`}>
          <div className="font-mono text-[11px] opacity-70"><time dateTime={e.createdAt}>{fmt(e.createdAt)}</time><div>#{e.id}</div></div>
          <div className="min-w-0">
            <p><span className="font-mono text-xs font-bold">{workspaceActionLabel(e.action)}</span>{e.target && <span className="opacity-75"> on {e.target}</span>}</p>
            <p className="truncate text-xs opacity-70">by {e.actor}</p>
            {n && <p className="mt-1 whitespace-pre-wrap break-words border-l-2 pl-2 text-sm">{n}</p>}
            {d && <p className="mt-1 break-all font-mono text-[11px] opacity-70">{d.length > 400 ? d.slice(0, 400) + '...' : d}</p>}
          </div></li>; })}
      </ol>}

    {events.length > 0 && <div className="flex flex-wrap items-center gap-3">
      {cursor != null
        ? <button type="button" onClick={() => void loadOlder()} disabled={olderBusy} data-testid="button-audit-older" className="rounded border px-3 py-1.5 text-sm disabled:opacity-50">{olderBusy ? 'Loading older' : 'Load older entries'}</button>
        : <span className="text-xs opacity-70" data-testid="text-audit-end">Beginning of log reached.</span>}
      {olderErr && <span role="alert" className="text-sm text-destructive" data-testid="error-audit-older">{olderErr}</span>}
    </div>}
  </section>;
}
