import { useState } from "react";
import { Copy } from "lucide-react";

export const btn = "inline-flex items-center gap-1.5 rounded border border-[#1f4a6a] bg-[#0b2236] px-2.5 py-1.5 text-xs text-slate-200 hover:border-[#22D3EE] disabled:opacity-40";
export const panel = "min-w-0 rounded-lg border border-[#16324a] bg-[#071827]/80 p-4";
export const h2 = "flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300";

/** Stored values are UTC. Shows browser-local rendering AND the UTC value; no zone is assumed. */
export function Stamp({ iso, testId }: { iso: string | null | undefined; testId?: string }) {
  if (!iso) return <span className="text-slate-500" data-testid={testId}>not reported</span>;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return <span className="font-mono text-[#F2A900]" data-testid={testId}>unparseable: {iso}</span>;
  return (
    <span className="inline-flex flex-col leading-tight" data-testid={testId}>
      <span className="font-mono text-slate-200">{d.toISOString().replace(".000Z", "Z")} UTC</span>
      <span className="text-[10px] text-slate-500">{d.toLocaleString()} (this browser's display zone)</span>
    </span>
  );
}

export function Hash({ label, value, testId }: { label: string; value: string | null; testId?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="min-w-0">
      <span className="text-[10px] uppercase tracking-wider text-slate-500">{label}</span>
      <div className="flex items-start gap-1.5">
        <code className="min-w-0 flex-1 select-all break-all font-mono text-[10px] text-slate-300" data-testid={testId}>{value ?? "none"}</code>
        {value && <button type="button" aria-label={`Copy ${label}`} className="shrink-0 text-slate-500 hover:text-[#22D3EE]" onClick={() => { void navigator.clipboard?.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200); }).catch(() => undefined); }}><Copy className="h-3 w-3" /></button>}
        {copied && <span className="text-[10px] text-emerald-300">copied</span>}
      </div>
    </div>
  );
}

export function ErrorBox({ error, onRetry, testId, fallback }: { error: unknown; onRetry: () => void; testId: string; fallback: string }) {
  return (
    <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded border border-red-500/60 bg-red-500/10 p-2 text-sm text-red-300" data-testid={testId}>
      {error instanceof Error ? error.message : fallback} No substitute data is shown.
      <button className={btn} onClick={onRetry} data-testid={`${testId}-retry`}>Retry</button>
    </div>
  );
}

export function Skeleton({ rows, testId }: { rows: number; testId: string }) {
  return <div className="mt-3 space-y-2" data-testid={testId}>{Array.from({ length: rows }, (_, i) => <div key={i} className="h-9 animate-pulse rounded bg-[#0b2236]" />)}</div>;
}

/** Cursor stack pager: Newest resets, Older follows server nextBeforeId. */
export function Pager({ depth, next, onNewest, onOlder, busy, prefix }: { depth: number; next: number | null | undefined; onNewest: () => void; onOlder: () => void; busy: boolean; prefix: string }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
      <button className={btn} disabled={depth === 0 || busy} onClick={onNewest} data-testid={`button-${prefix}-newest`}>Newest</button>
      <button className={btn} disabled={next == null || busy} onClick={onOlder} data-testid={`button-${prefix}-older`}>Older</button>
      <span data-testid={`text-${prefix}-page`}>Page {depth + 1}{next == null ? " · end of available records" : ""}</span>
    </div>
  );
}
