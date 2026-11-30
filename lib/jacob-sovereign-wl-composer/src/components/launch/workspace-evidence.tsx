import { workspaceActionLabel, workspaceTerminology } from '@/lib/workspace-copy';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { createCustomerApi, GovernanceRecord } from '@/lib/customer-api';
import { composerPath } from '@/lib/launch-logic';
import type { WorkspaceTelemetry, TelemetrySource } from '@/lib/white-label-telemetry';

type Api = ReturnType<typeof createCustomerApi>;
const when = (v: string | null | undefined) => (v ? new Date(v).toLocaleString() : 'No observation');
const msg = (e: unknown) => (e instanceof Error ? e.message : 'Request failed.');
const kind = (t: TelemetrySource['sourceType']) => ({
  desktop: 'Mac/desktop report',
  'cloud-edge': 'Edge/Pi report via API',
  'cloud-relay': 'Relay report via API',
  'cloud-hub': 'Hub report via API',
} as const)[t] ?? 'Unrecognized source';

export function WorkspaceEvidence({ api, slug, governance, limitations, accent }: {
  api: Api; slug: string; governance: GovernanceRecord[]; limitations: string[]; accent: string;
}) {
  const [data, setData] = useState<WorkspaceTelemetry | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [proofs, setProofs] = useState<Record<string, { state: 'loading' | 'ok' | 'error'; text: string }>>({});
  const req = useRef(0);

  const load = useCallback(async () => {
    const id = ++req.current;
    setLoading(true); setError('');
    try {
      const t = await api.telemetry(slug);
      if (id !== req.current) return;
      setData(t); setFetchedAt(new Date().toISOString());
    } catch (e) { if (id === req.current) { setData(null); setError(msg(e)); } }
    finally { if (id === req.current) setLoading(false); }
  }, [api, slug]);
  useEffect(() => {
    setProofs({});
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 30_000);
    return () => { window.clearInterval(timer); req.current++; };
  }, [load]);

  async function proof(eventId: string) {
    setProofs(p => ({ ...p, [eventId]: { state: 'loading', text: '' } }));
    try {
      const r = await api.telemetryProof(slug, eventId);
      setProofs(p => ({ ...p, [eventId]: { state: 'ok', text: JSON.stringify(r, null, 2) } }));
    } catch (e) { setProofs(p => ({ ...p, [eventId]: { state: 'error', text: `Proof for event ${eventId} in workspace ${slug}: ${msg(e)}` } })); }
  }

  const has = (t: 'desktop' | 'cloud') => data?.sources.some(s => (t === 'desktop') === (s.sourceType === 'desktop'));
  const card = 'rounded-xl border border-border bg-card p-5';
  return <div className="space-y-6" data-testid="evidence-root">
    <section className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-semibold">Source observations</h2>
          <p className="text-xs opacity-70" data-testid="text-telemetry-fetched">{fetchedAt ? `Fetched ${when(fetchedAt)}` : 'Not yet fetched'}{data?.summary.newestEventAt ? ` / newest event ${when(data.summary.newestEventAt)}` : ''}</p></div>
        <button type="button" onClick={() => void load()} disabled={loading} data-testid="button-refresh-telemetry" className="rounded-md border px-3 py-1.5 text-sm font-medium disabled:opacity-50" style={{ borderColor: accent }}>{loading ? 'Refreshing' : 'Refresh'}</button>
      </div>
      {error && <p role="alert" data-testid="error-telemetry" className="mt-3 rounded-md border border-red-700/30 bg-destructive/10 p-3 text-sm text-destructive">Telemetry could not be loaded: {error}. No observations are shown.</p>}
      {loading && !data && !error && <div aria-label="Loading telemetry" className="mt-4 h-20 animate-pulse rounded-lg bg-muted" />}
      {data && <>
        {data.errors.map((e, i) => <p key={i} role="alert" data-testid={`error-source-${e.source}`} className="mt-3 rounded-md border border-amber-700/30 bg-warning-surface p-3 text-sm text-warning"><strong>{e.source === 'desktop' ? 'Mac/desktop source' : 'Hub, Pi and relay source'} error:</strong> {e.message}</p>)}
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {(['cloud', 'desktop'] as const).map(t => {
            const list = data.sources.filter(s => (t === 'desktop') === (s.sourceType === 'desktop'));
            const failed = data.errors.some(e => e.source === t);
            return <div key={t} className="rounded-lg border border-border p-4" data-testid={`group-${t}`}>
              <h3 className="font-mono text-[11px] uppercase tracking-widest opacity-70">{t === 'desktop' ? 'Mac / desktop reports' : 'Hub, Pi and relay reports'}</h3>
              {list.length ? <ul className="mt-2 space-y-2">{list.map(s => <li key={s.id} data-testid={`source-${s.id}`} className="text-sm"><div className="flex justify-between gap-2"><strong>{s.label}</strong><span data-testid={`status-source-${s.id}`} className="font-mono text-xs">{s.status}</span></div><p className="text-xs opacity-70">{kind(s.sourceType)} ({s.sourceType}){s.platform ? ` / ${s.platform}` : ''}{s.role ? ` / ${s.role}` : ''} / reported via {s.sourceType} / last seen {when(s.lastSeen)}</p></li>)}</ul>
                : <p className="mt-2 text-sm opacity-80" data-testid={`empty-${t}`}>{failed ? 'Source unavailable; see error above.' : t === 'desktop' ? 'No Mac or desktop report has been received. Assignment and a signed receipt are required before anything appears here.' : 'No Hub, Pi or relay report has been received. This does not mean no Pi exists; none has reported to this workspace yet.'}{!failed && <> <a data-testid={`link-assign-${t}`} className="underline font-medium" href={composerPath(t === 'desktop' ? 'setup' : 'customer-access', slug)}>{t === 'desktop' ? 'Assign a Mac or desktop in setup' : 'Connect a Hub, Pi or relay in Membership & access'}</a></>}</p>}
            </div>;
          })}
        </div>
        {!has('cloud') && !has('desktop') && !data.errors.length && <p className="mt-3 text-xs opacity-70">Nothing is reported as online because no source has reported.</p>}
        <p className="mt-3 text-xs opacity-70" data-testid="text-telemetry-summary">{data.summary.sourceCount} sources / {data.summary.onlineCount} online / {data.summary.staleCount} stale / {data.summary.verifiedEventCount} verified events / {data.summary.legacyEventCount} legacy events</p>
        <h3 className="mt-5 text-sm font-semibold">Retained events</h3>
        {data.events.length ? <ul className="mt-2 divide-y divide-border">{data.events.map(ev => { const p = proofs[ev.id]; return <li key={ev.id} data-testid={`event-${ev.id}`} className="py-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><span><strong>{ev.eventType}</strong> from {ev.sourceLabel} ({kind(ev.sourceType)})</span><span className="text-xs opacity-70">{when(ev.receivedAt)}</span></div>
          <p className="text-xs opacity-80">{ev.summary}</p>
          <p className="font-mono text-[11px] opacity-70">{ev.accepted ? 'accepted' : 'not accepted'} / {ev.verificationStatus}{ev.receiptHash ? ` / ${ev.receiptHash}` : ''}</p>
          <button type="button" data-testid={`button-proof-${ev.id}`} onClick={() => void proof(ev.id)} disabled={p?.state === 'loading'} className="mt-2 rounded border px-2 py-1 text-xs font-medium" style={{ borderColor: accent }}>{p?.state === 'loading' ? 'Requesting' : 'Inspect retained proof'}</button>
          {p?.state === 'error' && <p role="alert" data-testid={`error-proof-${ev.id}`} className="mt-2 text-xs text-destructive">{p.text}</p>}
          {p?.state === 'ok' && <pre data-testid={`proof-${ev.id}`} className="mt-2 max-h-64 overflow-auto rounded bg-muted p-3 text-[11px]">{p.text}</pre>}
        </li>; })}</ul> : <p className="mt-2 text-sm opacity-80" data-testid="empty-events">No retained events for this workspace.</p>}
      </>}
    </section>
    <section className={card}>
      <h2 className="text-lg font-semibold">Governance records</h2>
      <p className="mt-1 text-xs opacity-70">Persisted administrative audit entries. They are not cryptographic proof and do not assert compliance.</p>
      {governance.length ? <ul className="mt-3 divide-y divide-border">{governance.map(g => <li key={String(g.id)} data-testid={`governance-${g.id}`} className="py-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{workspaceActionLabel(g.action)}</strong><time className="text-xs opacity-70">{when(g.createdAt)}</time></div>{g.target && <p className="break-all text-xs opacity-70">{g.target}</p>}{g.details != null && <pre className="mt-1 max-h-32 overflow-auto text-[11px] opacity-80">{typeof g.details === 'string' ? g.details : JSON.stringify(g.details, null, 2)}</pre>}</li>)}</ul>
        : <p className="mt-3 text-sm opacity-80" data-testid="empty-governance">No governance records returned.</p>}
      {limitations.length > 0 && <div className="mt-4 rounded-lg bg-muted p-3"><h3 className="text-xs font-semibold uppercase tracking-wider">Stated limitations</h3><ul className="mt-1 list-disc pl-5 text-xs" data-testid="list-limitations">{limitations.map((l, i) => <li key={i}>{workspaceTerminology(l)}</li>)}</ul></div>}
    </section>
  </div>;
}
