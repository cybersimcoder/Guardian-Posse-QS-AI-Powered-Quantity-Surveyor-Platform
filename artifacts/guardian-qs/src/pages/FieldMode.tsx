import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Hammer, ChevronRight, Wifi, WifiOff, Search } from "lucide-react";
import {
  FIELD_MODE_CATALOG,
  FIELD_MODE_CATEGORIES,
  FIELD_MODE_COUNT,
  type FieldCategory,
} from "@/lib/fieldModeCatalog";
import { SparkStatusBadge } from "@/components/SparkStatusBadge";

/**
 * Field Mode landing page.
 *
 * Mobile-/tablet-first layout for site crews: big tap targets, search,
 * category groupings, and a live online/offline indicator so the user
 * knows when they are truly disconnected.
 *
 * Every calc shown here is guaranteed field-ready by inclusion in
 * FIELD_MODE_CATALOG (see that file for the inclusion contract).
 */
export default function FieldMode() {
  const [, navigate] = useLocation();
  const [query, setQuery] = useState("");

  // ── Online/offline indicator ─────────────────────────────────────────────
  // navigator.onLine is best-effort but accurate enough for an indicator —
  // events fire on network state transitions.
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  // ── Filtering ────────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FIELD_MODE_CATALOG;
    return FIELD_MODE_CATALOG.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.path.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q),
    );
  }, [query]);

  const grouped = useMemo(() => {
    const map = new Map<FieldCategory, typeof FIELD_MODE_CATALOG[number][]>();
    for (const cat of FIELD_MODE_CATEGORIES) map.set(cat, []);
    for (const c of filtered) map.get(c.category)?.push(c);
    return map;
  }, [filtered]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SparkStatusBadge />
      <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        {/* ── Header ──────────────────────────────────────────────────── */}
        <header className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <Hammer className="w-6 h-6 text-[#00c8a0]" aria-hidden />
              <h1 className="text-3xl font-cormorant font-semibold">Field Mode</h1>
            </div>
            <div
              className={`flex items-center gap-2 text-xs font-mono uppercase tracking-wider px-2.5 py-1 rounded border ${
                online
                  ? "border-[#00c8a0]/50 text-[#00c8a0] bg-[#00c8a0]/10"
                  : "border-[#d4a843]/50 text-[#d4a843] bg-[#d4a843]/10"
              }`}
              data-testid="badge-connectivity"
            >
              {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {online ? "Online" : "Offline"}
            </div>
          </div>
          <p className="text-[10px] font-mono uppercase tracking-wider text-[#00c8a0]/80">
            Field-readiness predicate · Guardian QS domain ontology
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            The <span className="font-mono">field-ready</span> predicate of the
            domain ontology, materialized: a curated subset of{" "}
            <span className="font-mono">{FIELD_MODE_COUNT}</span> calculators
            verified to run entirely on-device — pure math, ≤5 inputs, no uploads
            required. Safe for nuclear vaults, remote sites, and crew tablets with
            intermittent connectivity. Each entry's inclusion rationale is in the
            catalog (audit-trail honest).
          </p>
        </header>

        {/* ── Search ──────────────────────────────────────────────────── */}
        <div className="relative">
          <label htmlFor="field-mode-search" className="sr-only">
            Search field calculators
          </label>
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" aria-hidden />
          <input
            id="field-mode-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search field calcs by name, path, or category…"
            aria-label="Search field calculators"
            className="w-full pl-10 pr-3 py-2 rounded-md bg-card border border-border focus:border-[#00c8a0] focus:outline-none text-sm"
            data-testid="input-field-search"
          />
        </div>

        {/* ── Grouped lists ───────────────────────────────────────────── */}
        {filtered.length === 0 && (
          <p className="text-sm text-muted-foreground italic py-8 text-center">
            No field calcs match "{query}".
          </p>
        )}

        {FIELD_MODE_CATEGORIES.map((cat) => {
          const items = grouped.get(cat) ?? [];
          if (items.length === 0) return null;
          return (
            <section key={cat} className="space-y-2">
              <h2 className="text-xs font-mono uppercase tracking-wider text-muted-foreground border-b border-border pb-1">
                {cat} · <span className="text-foreground/70">{items.length}</span>
              </h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {items.map((c) => (
                  <li key={c.path}>
                    <button
                      type="button"
                      onClick={() => navigate(`/calc${c.path}`)}
                      className="w-full text-left p-3 rounded-md border border-border bg-card hover:border-[#00c8a0] hover:bg-[#00c8a0]/5 transition-colors group"
                      data-testid={`field-calc-${c.path.slice(1)}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {c.label}
                          </p>
                          <p className="text-[10px] font-mono text-muted-foreground mt-0.5 truncate">
                            {c.path}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1.5 leading-snug">
                            {c.whyFieldReady}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-[#00c8a0] flex-shrink-0 mt-0.5" />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}

        <footer className="text-[10px] font-mono text-muted-foreground/60 pt-4 border-t border-border">
          Catalog is statically compiled into the bundle — works fully offline once
          this page has loaded once.
        </footer>
      </div>
    </div>
  );
}
