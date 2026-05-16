import { useLocation } from "wouter";
import { Hammer, ChevronRight } from "lucide-react";
import { FIELD_MODE_CATALOG, FIELD_MODE_COUNT } from "@/lib/fieldModeCatalog";

/**
 * Project-dashboard surface for Field Mode. Static — no API call. Shows the
 * 4 most-likely-useful field calcs (top of catalog) plus a link to the full
 * /field-mode landing page.
 *
 * HONESTY: the displayed picks are NOT personalized; they're a constant
 * top-slice of the static catalog. The button label reflects that.
 */
export function FieldModeCard() {
  const [, navigate] = useLocation();
  // Top 4: keeps the project dashboard scannable; deliberately not "smart".
  const featured = FIELD_MODE_CATALOG.slice(0, 4);

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Hammer className="w-4 h-4 text-[#00c8a0]" aria-hidden />
          <div>
            <p className="text-sm font-bold text-foreground">Field Mode</p>
            <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/70">
              Field-readiness predicate · domain ontology
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate("/field-mode")}
          className="text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded border border-border hover:border-[#00c8a0] hover:text-[#00c8a0] transition-colors flex items-center gap-1"
          data-testid="button-open-field-mode"
        >
          Open full catalog ({FIELD_MODE_COUNT}) <ChevronRight className="w-3 h-3" />
        </button>
      </div>
      <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
        Calculators verified to run on-device with no network. Sample picks:
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {featured.map((c) => (
          <li key={c.path}>
            <button
              type="button"
              onClick={() => navigate(`/calc${c.path}`)}
              className="text-xs font-mono px-2 py-1 rounded border border-border hover:border-[#00c8a0] hover:text-[#00c8a0] transition-colors"
              title={c.whyFieldReady}
              data-testid={`field-card-calc-${c.path.slice(1)}`}
            >
              {c.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
