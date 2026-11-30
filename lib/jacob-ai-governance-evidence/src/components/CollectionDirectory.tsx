import { Link } from 'wouter';
import { COLLECTION_METHODS, type CollectionSupport } from '@/lib/evidenceRoutes';

const SUPPORT_STYLE: Record<CollectionSupport, { label: string; cls: string }> = {
  supported: { label: 'Supported', cls: 'border-primary/40 text-primary' },
  manual: { label: 'Manual intake', cls: 'border-amber-500/40 text-amber-300' },
  unavailable: { label: 'Unavailable', cls: 'border-border text-muted-foreground' },
};

/**
 * One directory of collection methods. Last successful capture is only shown
 * when the caller passes a real retained timestamp; otherwise it says so.
 */
export default function CollectionDirectory({ lastCapture }: { lastCapture?: string | null }) {
  return (
    <div className="overflow-hidden rounded-xl border border-card-border bg-card" data-testid="collection-directory">
      <ul className="divide-y divide-border">
        {COLLECTION_METHODS.map(m => {
          const s = SUPPORT_STYLE[m.support];
          return (
            <li key={m.id} className="grid gap-2 p-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] sm:items-start" data-testid={`row-collection-${m.id}`}>
              <div>
                <p className="text-sm font-semibold">{m.name}</p>
                <span className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider ${s.cls}`}>{s.label}</span>
              </div>
              <div className="text-xs leading-relaxed text-muted-foreground">
                <p><span className="text-foreground/80">Source:</span> {m.source}</p>
                <p className="mt-1">{m.how}</p>
              </div>
              {m.href
                ? <Link href={m.href} data-testid={`link-collection-${m.id}`} className="text-xs font-semibold text-primary hover:underline underline-offset-4 sm:text-right">Open</Link>
                : <span className="text-xs text-muted-foreground sm:text-right">No connector</span>}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground" data-testid="text-last-capture">
        Latest retained record: {lastCapture ? new Date(lastCapture).toLocaleString() : 'not recorded for the selected scope'}. This does not establish a successful run for every source.
      </p>
    </div>
  );
}
