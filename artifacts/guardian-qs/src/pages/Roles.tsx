import { useLocation } from "wouter";
import { Users, ChevronRight } from "lucide-react";
import { ROLE_LANDINGS, ROLE_COUNT } from "@/lib/roleLandings";

/**
 * Roles index — landing-page picker.
 *
 * Five static role cards. Selecting a role navigates to /roles/<slug>.
 * Static catalog; no API calls.
 */
export default function Roles() {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <header className="space-y-2">
          <div className="flex items-center gap-3">
            <Users className="w-6 h-6 text-[#00c8a0]" aria-hidden />
            <h1 className="text-3xl font-cormorant font-semibold">Role Landings</h1>
          </div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-[#00c8a0]/80">
            Actor node · Guardian QS domain ontology
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            Each role is a typed lens over the same 274-calculator surface —
            daily calculators, project-scoped pages, and a recommended workflow
            kit, resolved through the domain ontology so two engineers see the
            same project differently without duplicating data.{" "}
            {ROLE_COUNT} role landings are configured.
          </p>
        </header>

        <ul className="grid gap-3 sm:grid-cols-2">
          {ROLE_LANDINGS.map((r) => (
            <li key={r.slug}>
              <button
                type="button"
                onClick={() => navigate(`/roles/${r.slug}`)}
                className="w-full text-left p-4 rounded-lg border border-border bg-card hover:bg-card/80 transition-colors group"
                style={{ borderLeftWidth: "3px", borderLeftColor: r.color }}
                data-testid={`role-card-${r.slug}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-foreground">{r.name}</p>
                    <p className="text-xs text-muted-foreground mt-1">{r.tagline}</p>
                    <p className="text-[10px] font-mono text-muted-foreground/70 mt-2">
                      {r.dailyCalcs.length} calcs · {r.projectPages.length} project pages
                      {r.recommendedKit ? ` · kit: ${r.recommendedKit.slug}` : ""}
                    </p>
                  </div>
                  <ChevronRight
                    className="w-4 h-4 flex-shrink-0 mt-1 group-hover:translate-x-0.5 transition-transform"
                    style={{ color: r.color }}
                  />
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
