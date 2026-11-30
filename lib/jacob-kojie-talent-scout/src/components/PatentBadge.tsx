import { PATENT_STATUS, patentLabel, type PatentStatus } from "@/lib/patent";

/**
 * Public patent marker. Honest by construction: before an application is filed
 * it reads "Patent application in preparation"; it only reads "Patent Pending"
 * once the status in src/lib/patent.ts is flipped to a filed stage. See
 * /patent-filing/STATUS.md.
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
  const filed = status.stage === "pending" || status.stage === "granted";
  return (
    <div
      className={`flex items-start gap-3 rounded-lg border p-4 ${
        filed
          ? "border-amber-500/50 bg-amber-500/10"
          : "border-border bg-muted/30"
      } ${className}`}
      data-testid="patent-badge"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={`mt-0.5 h-5 w-5 shrink-0 ${filed ? "text-amber-300" : "text-muted-foreground"}`}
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
        <div
          className={`text-sm font-bold uppercase tracking-wider ${filed ? "text-amber-300 dark:text-amber-300" : "text-foreground"}`}
        >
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
