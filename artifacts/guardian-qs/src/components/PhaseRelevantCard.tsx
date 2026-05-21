import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronRight, Loader2 } from "lucide-react";
import { apiHeaders, getApiBase } from "@/lib/api";

// ── Types mirroring /api/projects/:id/phase-context ─────────────────────────
interface ActivePhase {
  id: number;
  phaseName: string;
  phaseType: string;
  color: string;
  plannedStart: string;
  plannedEnd: string;
  completionPct: number;
  inDateRange: boolean;
}
interface RecommendedCalc {
  calcPath: string;
  weight: number;
}
interface PhaseContext {
  hasPhases: boolean;
  activePhase: ActivePhase | null;
  allComplete?: boolean;
  recommendedCalcs: RecommendedCalc[];
}

// Best-effort path → human label (no calc-name catalog yet, so derive from slug).
function humanize(calcPath: string): string {
  return calcPath
    .replace(/^\//, "")
    .split("-")
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w[0]!.toUpperCase() + w.slice(1)))
    .join(" ");
}

/**
 * Phase-Relevant Calculators card.
 *
 * HONESTY rule:
 *   - If the project has no phases defined → empty-state with CTA to set them up.
 *   - If every phase is complete → say so; show no calcs (no fake recommendations).
 *   - If the active phase has no tagged calcs → say so; show no calcs.
 *
 * Active-phase derivation runs server-side in /phase-context — this card is
 * a thin render layer.
 */
export function PhaseRelevantCard({ projectId }: { projectId: string }) {
  const [, navigate] = useLocation();

  const { data, isLoading, isError } = useQuery<PhaseContext>({
    queryKey: ["phase-context", Number(projectId)],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/projects/${projectId}/phase-context`, {
        headers: apiHeaders(),
      });
      if (!r.ok) throw new Error("failed to load phase context");
      return r.json();
    },
  });

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-[#00c8a0]" aria-hidden />
          <div>
            <p className="text-sm font-bold text-foreground">Phase-Relevant Calculators</p>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/70">
              Lifecycle-phase node · domain ontology
            </p>
          </div>
        </div>
        {data?.activePhase && (
          <span
            className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border"
            style={{
              color: data.activePhase.color,
              borderColor: `${data.activePhase.color}55`,
              backgroundColor: `${data.activePhase.color}15`,
            }}
            data-testid="badge-active-phase"
          >
            {data.activePhase.phaseName}
          </span>
        )}
      </div>

      {/* ── States ─────────────────────────────────────────────────────── */}
      {isLoading && (
        <div className="text-xs text-muted-foreground flex items-center gap-2">
          <Loader2 className="w-3 h-3 animate-spin" /> Loading phase context…
        </div>
      )}

      {isError && (
        <p className="text-xs text-destructive">Could not load phase context.</p>
      )}

      {data && !data.hasPhases && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground italic">
            No project phases defined yet — phase-relevant recommendations need a phase
            timeline to anchor against.
          </p>
          <button
            type="button"
            onClick={() => navigate(`/projects/${projectId}/timeline`)}
            className="text-xs font-mono uppercase tracking-wider px-2.5 py-1 rounded border border-border hover:border-[#00c8a0] hover:text-[#00c8a0] transition-colors"
            data-testid="button-define-phases"
          >
            Define phases →
          </button>
        </div>
      )}

      {data?.hasPhases && data.allComplete && (
        <p className="text-xs text-muted-foreground italic">
          All defined phases are 100% complete — no active phase to recommend calculators
          for.
        </p>
      )}

      {data?.activePhase && data.recommendedCalcs.length === 0 && (
        <p className="text-xs text-muted-foreground italic">
          No calculators tagged for phase type{" "}
          <span className="font-mono">{data.activePhase.phaseType}</span> yet.
          An admin can tag calculators via the API.
        </p>
      )}

      {data?.activePhase && data.recommendedCalcs.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
            Top {data.recommendedCalcs.length} calculators tagged for{" "}
            <span className="font-mono">{data.activePhase.phaseType}</span>
            {data.activePhase.inDateRange ? (
              <> — in active date range.</>
            ) : (
              <> — first incomplete phase; date range not yet reached.</>
            )}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {data.recommendedCalcs.map((c) => (
              <li key={c.calcPath}>
                <button
                  type="button"
                  onClick={() => navigate(`/calc${c.calcPath}`)}
                  className="text-xs font-mono px-2 py-1 rounded border border-border hover:border-[#00c8a0] hover:text-[#00c8a0] transition-colors flex items-center gap-1.5"
                  title={`Weight ${c.weight}`}
                  data-testid={`phase-calc-${c.calcPath.slice(1)}`}
                >
                  {humanize(c.calcPath)}
                  <ChevronRight className="w-3 h-3 opacity-50" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
