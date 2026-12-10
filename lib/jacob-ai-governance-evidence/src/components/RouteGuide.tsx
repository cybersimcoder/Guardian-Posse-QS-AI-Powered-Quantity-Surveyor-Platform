import { Link } from 'wouter';
import { ArrowRight } from 'lucide-react';
import { routeMeta } from '@/lib/evidenceRoutes';

/** Compact purpose / reads / storage / permission / next-action strip for an evidence page. */
export default function RouteGuide({ path, className = '' }: { path: string; className?: string }) {
  const meta = routeMeta(path);
  if (!meta) return null;
  const rows: [string, string][] = [
    ['Purpose', meta.purpose],
    ['Reads or collects', meta.reads],
    ['Retained in', meta.storage],
    ['Access', meta.permission],
  ];
  return (
    <section aria-label={`${meta.title} page guide`} data-testid={`route-guide-${path.replace(/\//g, '-').replace(/^-/, '') || 'root'}`}
      className={`rounded-xl border border-card-border bg-card ${className}`}>
      <dl className="grid gap-px overflow-hidden rounded-t-xl bg-border sm:grid-cols-2 lg:grid-cols-4">
        {rows.map(([term, value]) => (
          <div key={term} className="bg-card p-4">
            <dt className="text-[10px] font-mono uppercase tracking-widest text-primary">{term}</dt>
            <dd className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
        <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
          {meta.access === 'public' ? 'Public page' : meta.access === 'admin' ? 'Access policy: administrators' : 'Access policy: authenticated users'}
        </span>
        <Link href={meta.next.href} data-testid={`link-guide-next-${meta.next.href.replace(/[^a-z0-9]+/gi, '-')}`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline underline-offset-4">
          Next: {meta.next.label} <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}
