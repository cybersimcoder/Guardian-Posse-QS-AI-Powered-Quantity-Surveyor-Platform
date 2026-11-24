import React, { useCallback, useEffect, useRef, useState } from 'react';

const API = '/api';
type SourceDef = { id: string; title: string; path: string; note: string };
export const LOCAL_SOURCES: SourceDef[] = [
  { id: 'status', title: 'API host status', path: '/gp-rtos/status', note: 'Process and host counters reported by the API host.' },
  { id: 'dispatch-log', title: 'Dispatch log (retained, most recent 50)', path: '/gp-rtos/dispatch-log', note: 'Retained in API host memory; not an authenticated customer audit.' },
  { id: 'meza-10-state', title: 'GP-MEZA-10 state', path: '/gp-rtos/meza-10/state', note: 'State snapshot held by the API host process.' },
  { id: 'meza-09-10-proof', title: 'GP-MEZA-09/10 bounded governance computation', path: '/gp-rtos/meza-09-10/proof', note: 'A bounded computation run by the API host on request.' },
];
const isRec = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function SourcePanel({ def }: { def: SourceDef }) {
  const [data, setData] = useState<unknown>(undefined);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [at, setAt] = useState<string | null>(null);
  const [raw, setRaw] = useState(false);
  const seq = useRef(0);
  const load = useCallback(async () => {
    const id = ++seq.current; setLoading(true);
    try {
      const r = await fetch(`${API}${def.path}`, { headers: { Accept: 'application/json' }, credentials: 'include', cache: 'no-store' });
      const body = await r.json().catch(() => undefined);
      if (id !== seq.current) return;
      if (!r.ok) throw new Error(isRec(body) && typeof body.error === 'string' ? `${r.status} ${body.error}` : `HTTP ${r.status}`);
      if (body === undefined) throw new Error('Response was not valid JSON.');
      setData(body); setError(''); setAt(new Date().toISOString());
    } catch (e) { if (id === seq.current) { setData(undefined); setError(e instanceof Error ? e.message : 'Request failed.'); } }
    finally { if (id === seq.current) setLoading(false); }
  }, [def.path]);
  useEffect(() => {
    void load();
    const t = window.setInterval(() => { if (!document.hidden) void load(); }, 30_000);
    return () => { window.clearInterval(t); seq.current++; };
  }, [load]);

  const events = def.id === 'dispatch-log' && isRec(data) && Array.isArray(data.events) ? data.events : null;
  const scalars = isRec(data) ? Object.entries(data).filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v) || v === null) : [];
  return <section className="rounded-xl border border-black/10 bg-white/70 p-5" data-testid={`local-${def.id}`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-semibold">{def.title}</h2><p className="text-xs opacity-70">{def.note}</p>
        <p className="font-mono text-[11px] opacity-70" data-testid={`local-${def.id}-fetched`}>GET {API}{def.path} / {at ? `fetched ${new Date(at).toLocaleString()}` : 'not fetched'}</p></div>
      <button type="button" onClick={() => void load()} disabled={loading} data-testid={`button-refresh-${def.id}`} className="rounded-md border px-3 py-1.5 text-sm font-medium disabled:opacity-50">{loading ? 'Refreshing' : 'Refresh'}</button>
    </div>
    {error && <p role="alert" data-testid={`error-local-${def.id}`} className="mt-3 rounded-md border border-red-700/30 bg-red-50 p-3 text-sm text-red-900">{def.title} failed: {error}. Nothing is shown for this source.</p>}
    {loading && data === undefined && !error && <div aria-label={`Loading ${def.title}`} className="mt-3 h-16 animate-pulse rounded bg-black/5" />}
    {data !== undefined && <>
      {scalars.length > 0 && <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2" data-testid={`local-${def.id}-fields`}>{scalars.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="opacity-70">{k}</dt><dd className="font-mono text-xs" data-testid={`field-${def.id}-${k}`}>{String(v)}</dd></div>)}</dl>}
      {events && (events.length ? <ul className="mt-3 divide-y divide-black/10" data-testid="local-dispatch-events">{events.map((ev, i) => <li key={i} className="py-2"><details><summary className="cursor-pointer text-sm" data-testid={`event-local-${i}`}>{isRec(ev) ? Object.entries(ev).filter(([, v]) => typeof v === 'string' || typeof v === 'number').slice(0, 3).map(([k, v]) => `${k}: ${v}`).join(' / ') : `Record ${i + 1}`}</summary><pre className="mt-2 max-h-64 overflow-auto rounded bg-black/5 p-3 text-[11px]">{JSON.stringify(ev, null, 2)}</pre></details></li>)}</ul> : <p className="mt-3 text-sm opacity-80" data-testid="empty-local-dispatch">The API host retains no dispatch events.</p>)}
      <button type="button" onClick={() => setRaw(r => !r)} data-testid={`button-raw-${def.id}`} className="mt-3 text-xs underline">{raw ? 'Hide' : 'Inspect'} full response</button>
      {raw && <pre data-testid={`raw-${def.id}`} className="mt-2 max-h-96 overflow-auto rounded bg-black/5 p-3 text-[11px]">{JSON.stringify(data, null, 2)}</pre>}
    </>}
  </section>;
}

export default function LocalOperations() {
  return <div className="min-h-[100dvh] bg-[#f4f3ef] text-[#1b1f21]" data-testid="local-operations">
    <header className="border-b border-black/10 px-6 py-8 md:px-12"><div className="mx-auto max-w-5xl">
      <p className="font-mono text-[11px] uppercase tracking-[.2em] opacity-70">Installed system console</p>
      <h1 className="mt-2 text-3xl font-semibold">Local operations view</h1>
      <a href="?native=1&amp;product=nucleus" className="mt-3 inline-block underline">Open local Nucleus compression</a>
      <p className="mt-3 max-w-2xl text-sm opacity-80" data-testid="text-local-boundary">These are observations from the API host this console is installed with, plus a bounded governance computation it runs on request. They are not native kernel readiness, physical Pi readiness or hardware acceptance. They are not an authenticated customer audit, a blockchain record or a compliance finding. This view is read-only and independent of any customer workspace.</p>
    </div></header>
    <main className="mx-auto max-w-5xl space-y-5 px-6 py-8 md:px-12">{LOCAL_SOURCES.map(d => <SourcePanel key={d.id} def={d} />)}</main>
  </div>;
}
