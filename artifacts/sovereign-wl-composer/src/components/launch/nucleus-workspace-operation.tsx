import React, { useState, type FormEvent } from 'react';
import type { CustomerNucleusMeasurement } from '@workspace/api-client-react';
import type { createCustomerApi } from '@/lib/customer-api';

export function NucleusWorkspaceOperation({ api, slug }: { api: ReturnType<typeof createCustomerApi>; slug: string }) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<CustomerNucleusMeasurement>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const size = new TextEncoder().encode(text).length;
  async function verify(event: FormEvent) {
    event.preventDefault();
    if (busy || size === 0 || size > 16384) return;
    setBusy(true); setError(''); setResult(undefined);
    try { setResult(await api.verifyNucleusPayload(slug, text)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Verification failed.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={e => void verify(e)} className="grid gap-4" data-testid="nucleus-roundtrip">
    <div><p className="font-mono text-[11px] uppercase tracking-widest text-emerald-800">Nucleus · NC2</p>
      <h3 className="mt-1 text-xl font-semibold">Verify an exact text roundtrip</h3>
      <p className="mt-1 max-w-xl text-sm text-slate-700">The API host compresses and restores UTF-8 text in memory. Use non-sensitive samples only. This is not a data-center throughput, video, codebook, or PCM acceptance test.</p></div>
    <label className="grid gap-2 text-sm font-medium">Non-sensitive input
      <textarea value={text} disabled={busy} onChange={e => { setText(e.target.value); setResult(undefined); setError(''); }}
        maxLength={16384} rows={4} className="w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-sm"
        placeholder="Enter UTF-8 text" />
    </label>
    <div className="flex flex-wrap items-center gap-3"><button disabled={busy || size === 0 || size > 16384}
      className="min-h-11 rounded-lg bg-[#13302b] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Verifying…' : 'Compress and verify'}</button>
      <span className="text-xs text-slate-700">{size.toLocaleString()} / 16,384 bytes</span></div>
    {error && <p role="alert" className="text-sm font-medium text-red-800">{error}</p>}
    {result && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
      <p className="font-semibold">Byte-for-byte restoration verified</p>
      <p className="mt-1 text-sm">{result.originalBytes.toLocaleString()} → {result.compressedBytes.toLocaleString()} bytes · {result.savingsPercent.toFixed(1)}% codec savings before transport overhead</p>
      <p className="mt-2 break-all font-mono text-xs">SHA-256: {result.sha256}</p>
    </div>}
  </form>;
}
