import React, { useEffect, useState } from 'react';
import type { createCustomerApi } from '@/lib/customer-api';
import type { WorkspaceTelemetry } from '@/lib/white-label-telemetry';

export function HomeDeviceObservations({ api, slug }: { api: ReturnType<typeof createCustomerApi>; slug: string }) {
  const [data, setData] = useState<WorkspaceTelemetry>();
  const [error, setError] = useState('');
  useEffect(() => {
    let closed = false, pending = false;
    const refresh = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const value = await api.telemetry(slug);
        if (!closed) { setData(value); setError(''); }
      } catch {
        if (!closed) { setData(undefined); setError('Assigned device observations could not be loaded.'); }
      } finally { pending = false; }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30_000);
    window.addEventListener('focus', refresh);
    return () => { closed = true; window.clearInterval(interval); window.removeEventListener('focus', refresh); };
  }, [api, slug]);
  const groups = [
    { name: 'Computer', sources: data?.sources.filter(s => s.sourceType === 'desktop') ?? [] },
    { name: 'Sovereign Pi', sources: data?.sources.filter(s => s.sourceType === 'cloud-edge' &&
      /^(sovereign(?:[-_ ]pi[-_ ]?1)?|pi[-_ ]?1)$/i.test(s.role ?? '')) ?? [] },
  ];
  return <div className="space-y-3">
    <h3 className="text-lg font-semibold">Assigned home devices</h3>
    <p className="text-sm">One computer and one Pi are planned. Only reports from assigned workspace sources appear here; a report does not qualify an installation.</p>
    {error ? <p role="alert" className="text-sm text-red-800">{error}</p> : !data ? <p role="status" className="text-sm">Loading device observations…</p> : <>
      {data.errors.map(e => <p key={e.source} role="alert" className="text-sm text-amber-950">{e.source === 'desktop' ? 'Computer' : 'Pi'} feed unavailable.</p>)}
      <div className="grid gap-3 sm:grid-cols-2">{groups.map(g => <section key={g.name} className="rounded-lg border p-3">
        <h4 className="font-semibold">{g.name}</h4>
        {!g.sources.length ? <p className="text-sm">No matching report.</p> : <ul className="space-y-2 pt-1">{g.sources.map(s => <li key={s.id} className="break-words text-sm"><strong>{s.label}</strong> · {s.status}
          <span className="block text-xs">{s.lastSeen ? new Date(s.lastSeen).toLocaleString() : 'No timestamp reported'}</span></li>)}</ul>}
      </section>)}</div>
    </>}
  </div>;
}
