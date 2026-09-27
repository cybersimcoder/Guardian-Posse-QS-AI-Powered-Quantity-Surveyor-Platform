/** Evidence levels are independent: a lower-level observation never implies a higher one. */
export const PROVENANCE_STALE_MS = 90_000;

export function freshAt(value: string | null | undefined, now: number, maxAge = PROVENANCE_STALE_MS): boolean {
  if (!value) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && time <= now && now - time <= maxAge;
}

export function observedAt(value: string | null | undefined): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "not available";
  return new Date(value).toLocaleString();
}

export default function ProvenanceLegend() {
  return (
    <div className="border-t border-white/10 pt-3 mt-3 text-[11px] leading-relaxed text-slate-400" data-testid="legend-provenance">
      <span className="uppercase tracking-widest font-semibold text-slate-300">Evidence legend</span>
      <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
        <span>Local queued</span><span className="text-slate-600">≠</span>
        <span>Hub received</span><span className="text-slate-600">≠</span>
        <span>Device-signed</span><span className="text-slate-600">≠</span>
        <span>Physical execution</span>
      </div>
      <p className="mt-1 text-slate-500">Each claim requires its own evidence. Unknown means not observed here, not successful.</p>
    </div>
  );
}