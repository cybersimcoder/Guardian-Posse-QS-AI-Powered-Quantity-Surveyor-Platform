import { PATENT_STATUS, patentLabel, type PatentStatus } from "@/lib/patent";

/**
 * Public patent marker. Honest by construction:
 *   preparing  → neutral grey — "Patent application in preparation"
 *   submitted  → blue tint   — "Patent application filed {date}"
 *   pending    → amber gold  — "Patent Pending"  (only after USPTO filing receipt)
 *   granted    → amber gold  — "U.S. Patent No. …"
 * See /patent-filing/STATUS.md.
 */
export function PatentBadge({
  status = PATENT_STATUS,
  scope,
  className = "",
}: {
  status?: PatentStatus;
  scope?: string;
  className?: string;
}) {
  const label = patentLabel(status);
  const granted = status.stage === "pending" || status.stage === "granted";
  const submitted = status.stage === "submitted";

  const borderCls = granted
    ? "border-amber-500/50 bg-amber-500/10"
    : submitted
    ? "border-sky-400/40 bg-sky-400/5"
    : "border-border bg-muted/30";

  const iconCls = granted
    ? "text-amber-500"
    : submitted
    ? "text-sky-400"
    : "text-muted-foreground";

  const labelCls = granted
    ? "text-amber-600 dark:text-amber-300"
    : submitted
    ? "text-sky-600 dark:text-sky-300"
    : "text-foreground";

  return (
    <div
      className={`flex items-start gap-3 rounded-lg border p-4 ${borderCls} ${className}`}
      data-testid="patent-badge"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={`mt-0.5 h-5 w-5 shrink-0 ${iconCls}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 2 4 5v6c0 5 3.4 8.5 8 11 4.6-2.5 8-6 8-11V5l-8-3Z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
      <div>
        <div className={`text-sm font-bold uppercase tracking-wider ${labelCls}`}>
          {label}
        </div>
        {scope ? (
          <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {scope}
          </div>
        ) : null}
      </div>
    </div>
  );
}
