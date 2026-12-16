import React, { useState, type ReactNode } from 'react';
import { ChevronDown, Lock } from 'lucide-react';

export type RuntimeProduct = { id: string; name: string; entitled: boolean; canOpen: boolean; reason: string; installation: string; runtime: string; readiness: string; content?: ReactNode };
type Props = { profileName: string; targets: string[]; approved: boolean; products: readonly RuntimeProduct[]; editHref: string; accent: string; initialProduct?: string };

const tone = (s: string) => /^(verified|ready|running|installed|healthy)$/i.test(s) ? '#2f7a55' : /fail|error|denied|blocked/i.test(s) ? '#b4412f' : '#a07a24';

export function DeploymentRuntimePanel({ profileName, targets, approved, products, editHref, accent, initialProduct }: Props) {
  const [open, setOpen] = useState<string | null>(initialProduct ?? null);
  return <section className="overflow-hidden rounded-xl border border-black/10 bg-white/75 text-[#1b1f21]" style={{ borderTop: `3px solid ${accent}` }} data-testid="runtime-deployment">
    <header className="flex flex-wrap items-start justify-between gap-3 p-5">
      <div className="min-w-0">
        <p className="font-mono text-[11px] uppercase tracking-[.2em] opacity-60">Deployment</p>
        <h2 className="mt-1 text-lg font-semibold" data-testid="text-runtime-profile">{profileName || 'No profile selected'}</h2>
        <ul className="mt-2 flex flex-wrap gap-1.5" data-testid="list-runtime-targets">
          {targets.length ? targets.map(t => <li key={t} className="rounded border border-black/15 px-2 py-0.5 font-mono text-[11px]">{t}</li>) : <li className="text-xs opacity-60">No targets recorded.</li>}
        </ul>
      </div>
      <div className="flex flex-col items-end gap-2">
        <span data-testid="status-runtime-approved" className="rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-white" style={{ background: approved ? '#2f7a55' : '#a07a24' }}>{approved ? 'Launch approved' : 'Awaiting approval'}</span>
        <a href={editHref} data-testid="link-edit-deployment" className="text-xs underline">Edit deployment</a>
      </div>
    </header>
    {!approved && <p className="mx-5 mb-4 rounded-md border border-amber-600/30 bg-amber-500/10 p-3 text-sm" role="status" data-testid="text-runtime-unapproved">Products stay closed until an administrator approves the current configuration.</p>}
    {products.length === 0 ? <p className="border-t border-black/10 p-6 text-center text-sm opacity-70" data-testid="empty-runtime-products">No products are part of this deployment.</p>
      : <ul className="divide-y divide-black/10 border-t border-black/10">
        {products.map(p => { const live = p.canOpen && approved; const isOpen = open === p.id && live; return <li key={p.id} data-testid={`runtime-product-${p.id}`}>
          <div className="flex flex-wrap items-center gap-3 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-semibold">{!live && <Lock className="h-3.5 w-3.5 opacity-50" aria-hidden />}{p.name}{!p.entitled && <span className="rounded border border-black/20 px-1.5 font-mono text-[10px] font-normal uppercase">Not licensed</span>}</p>
              <dl className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]">
                {([['Install', p.installation], ['Runtime', p.runtime], ['Readiness', p.readiness]] as const).map(([k, v]) => <div key={k} className="flex items-center gap-1.5"><dt className="opacity-55">{k}</dt><dd className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full" style={{ background: tone(v) }} />{v || 'unknown'}</dd></div>)}
              </dl>
              {!live && p.reason && <p className="mt-1.5 text-xs opacity-70" data-testid={`text-reason-${p.id}`}>{p.reason}</p>}
            </div>
            <button type="button" disabled={!live} aria-expanded={isOpen} aria-controls={`product-panel-${p.id}`} onClick={() => setOpen(isOpen ? null : p.id)} data-testid={`button-open-product-${p.id}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-current px-3 py-1.5 text-sm font-medium disabled:opacity-35">
              {isOpen ? 'Close' : 'Open'}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} /></button>
          </div>
          {isOpen && <div id={`product-panel-${p.id}`} className="border-t border-black/10 bg-white/60 p-5">{p.content ?? <p className="text-sm opacity-70">This product has no workspace view yet.</p>}</div>}
        </li>; })}
      </ul>}
  </section>;
}
