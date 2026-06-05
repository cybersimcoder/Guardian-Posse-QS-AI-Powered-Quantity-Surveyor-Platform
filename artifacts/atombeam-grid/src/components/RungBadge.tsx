import { RUNGS, RUNG_ORDER, type Rung } from "@/data/readiness";

/** Shared rung pill used across the readiness dashboard, the CMMC map, and the
 * Ask Kojie terminal so every surface speaks the same ladder. */
export function RungBadge({ rung }: { rung: Rung }) {
  const m = RUNGS[rung];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest ${m.badge}`}
      data-testid={`rung-badge-${m.key}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {m.key} · {m.label}
    </span>
  );
}

/** Five-segment ladder bar filled up to the earned rung. */
export function RungLadder({ rung }: { rung: Rung }) {
  return (
    <div className="flex items-center gap-0.5" aria-hidden="true">
      {RUNG_ORDER.map((r) => (
        <span
          key={r}
          className={`h-1.5 w-5 rounded-sm ${
            r <= rung ? RUNGS[rung].bar : "bg-border"
          }`}
        />
      ))}
    </div>
  );
}
