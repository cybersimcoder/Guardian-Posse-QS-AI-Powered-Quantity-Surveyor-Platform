import React, { useMemo } from 'react';
import { ExternalLink, ShieldQuestion } from 'lucide-react';
import { receiptContextFromEnv } from '@/lib/receipt-context';
import { BOUNDARY_COPY, MODEL_STATUS, modelRequirements, receiptLinks } from '@/lib/receipt-links';

export default function ReceiptDestinations({ showModel = false }: { showModel?: boolean }) {
  const resolved = useMemo(() => {
    try { return { links: receiptLinks(receiptContextFromEnv()), error: null as string | null }; }
    catch (e) { return { links: [], error: e instanceof Error ? e.message : 'Invalid configuration.' }; }
  }, []);
  return (
    <section aria-labelledby="receipt-dest-title" className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-4" data-testid="receipt-destinations">
      <h2 id="receipt-dest-title" className="text-xl font-semibold">Receipt destinations (read-only)</h2>
      <p className="text-sm text-muted-foreground" data-testid="text-boundary-hosted">{BOUNDARY_COPY.hosted}</p>
      <p className="text-sm text-muted-foreground" data-testid="text-boundary-offline">{BOUNDARY_COPY.offline}</p>
      {resolved.error && <p role="alert" className="rounded-lg border border-destructive/50 p-3 text-xs" data-testid="receipt-links-unavailable">Receipt links unavailable: {resolved.error} Native source unavailable; nothing is inferred from the host.</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {resolved.links.map(d => (
          <li key={d.id} className="rounded-lg border border-border bg-background/70 p-3 text-xs">
            <a href={d.href} className="font-semibold underline inline-flex items-center gap-1.5 min-h-11" data-testid={`link-receipt-${d.id}`}>{d.title}<ExternalLink className="size-3" /></a>
            <p className="mt-1 text-muted-foreground">{d.evidenceBoundary}</p>
          </li>
        ))}
      </ul>
      {showModel && (
        <div className="rounded-lg border border-[#b57936]/50 bg-[#f1eadd]/50 p-4 text-xs space-y-2" data-testid="model-handoff">
          <p className="font-semibold flex items-center gap-2"><ShieldQuestion className="size-4" />Model handoff: <span data-testid="status-model-handoff">{MODEL_STATUS}</span></p>
          <p>{BOUNDARY_COPY.model}</p>
          <ul className="list-disc pl-5 space-y-1">{modelRequirements().map(r => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
