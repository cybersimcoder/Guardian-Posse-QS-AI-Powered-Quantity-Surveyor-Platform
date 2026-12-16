import { useState, useEffect, useRef, useCallback, useMemo, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Search, X, ChevronRight } from "lucide-react";
import { CATEGORIES } from "@/lib/navCategories";
import { KOJIE_TOOLS_UNIQUE_ROUTE_COUNT } from "@/lib/catalogInventory";

// ─── Flat search index ────────────────────────────────────────────────────────

interface ToolEntry {
  label: string;
  path: string;
  href?: string;
  desc: string;
  catKey: string;
  catLabel: string;
  catShort: string;
}

const SEARCH_INDEX: ToolEntry[] = CATEGORIES.flatMap(cat =>
  cat.tools.map(t => ({
    label: t.label,
    path: t.path,
    href: (t as any).href,
    desc: t.desc,
    catKey: cat.key,
    catLabel: cat.fullLabel,
    catShort: cat.label,
  }))
);

// Extra static entries (regulations, blog, marssim landing)
const STATIC_ENTRIES: ToolEntry[] = [
  { label: "Regulations Library",  path: "/regulations-library", desc: "NRC · MARSSIM · IEEE · ASME · OSHA · AACE — 178 standards searchable by citation", catKey: "nuclear", catLabel: "Nuclear Decommissioning", catShort: "NUCLEAR" },
  { label: "MARSSIM Software",      path: "/marssim-software",    desc: "MARSSIM-native FSS platform · DCGL derivation · scan planner · WRS · Sign Test", catKey: "nuclear", catLabel: "Nuclear Decommissioning", catShort: "NUCLEAR" },
  { label: "Blog",                  path: "/blog",                desc: "Engineering articles · MARSSIM guides · EVM tutorials · D&D field notes", catKey: "general", catLabel: "General", catShort: "BLOG" },
];

const ALL_ENTRIES = [...SEARCH_INDEX, ...STATIC_ENTRIES];

// ─── Abbreviation / synonym map ───────────────────────────────────────────────

const SYNONYMS: Record<string, string[]> = {
  "wrs":    ["wilcoxon rank sum", "wrs calculator"],
  "dcgl":   ["derived concentration guideline", "dcgl calculator"],
  "alara":  ["as low as reasonably achievable", "alara estimator"],
  "dac":    ["derived air concentration", "dac calculator"],
  "mda":    ["minimum detectable activity", "mda calculator"],
  "pue":    ["power usage effectiveness"],
  "evm":    ["earned value management", "evm calculator"],
  "cpi":    ["cost performance index"],
  "spi":    ["schedule performance index"],
  "eac":    ["estimate at completion"],
  "nfpa":   ["arc flash", "nfpa 70e"],
  "ieee":   ["arc flash", "ieee 1584"],
  "arc":    ["arc flash calculator"],
  "nec":    ["national electrical code", "wire sizing"],
  "psv":    ["pressure safety valve", "psv sizing", "api 520"],
  "hazop":  ["hazard and operability", "hazop worksheet", "guideword", "deviation analysis", "iec 61882"],
  "bowtie": ["bow tie", "bow-tie", "barrier analysis", "threat consequence", "top event"],
  "api754": ["api 754", "process safety event", "tier 1", "tier 2", "pse classification", "incident tier", "release threshold"],
  "lopa":   ["layer of protection analysis", "ipl", "sil determination", "initiating event frequency"],
  "fss":    ["final status survey", "marssim"],
  "tco":    ["total cost of ownership", "data center tco"],
  "ups":    ["uninterruptible power supply", "ups runtime"],
  "raid":   ["redundant array", "raid calculator"],
  "k8s":    ["kubernetes", "k8s resource planner"],
  "pid":    ["proportional integral derivative", "pid tuning"],
  "oee":    ["overall equipment effectiveness", "oee calculator"],
  "eoq":    ["economic order quantity"],
  "lmtd":  ["log mean temperature difference", "heat exchanger"],
  "asme":  ["pressure vessel", "pipe wall"],
  "plc":   ["programmable logic controller", "plc io sizing"],
  "vfd":   ["variable frequency drive", "vfd sizer"],
  "rtd":   ["resistance temperature detector", "rtd calculator"],
  "hvac":  ["heating ventilation air conditioning"],
  "idf":   ["intensity duration frequency", "precipitation"],
  "nudat": ["nuclear data", "iaea", "nudat lookup"],
  "marssim": ["minimum sample", "wrs", "sign test", "final status survey"],
};

// ─── Scoring engine ───────────────────────────────────────────────────────────

function buildTokens(query: string): string[] {
  const base = query.toLowerCase().trim();
  const tokens = base.split(/[\s,·]+/).filter(t => t.length > 0);

  // Expand abbreviations
  const expanded = new Set(tokens);
  for (const tok of tokens) {
    const syns = SYNONYMS[tok];
    if (syns) syns.forEach(s => s.split(/\s+/).forEach(w => expanded.add(w)));
  }
  return [...expanded];
}

function scoreEntry(entry: ToolEntry, query: string, tokens: string[]): number {
  const label  = entry.label.toLowerCase();
  const desc   = entry.desc.toLowerCase();
  const path   = entry.path.toLowerCase();
  const catL   = entry.catLabel.toLowerCase();
  const catS   = entry.catShort.toLowerCase();
  const q      = query.toLowerCase();

  let score = 0;

  // ── Label matching (highest weight) ──────────────────────────────────────
  if (label === q)                         score += 200;
  else if (label.startsWith(q))            score += 120;
  else if (label.includes(q))              score += 80;

  // ── Path matching ─────────────────────────────────────────────────────────
  const qPath = q.replace(/\s+/g, "-");
  if (path.includes(qPath))               score += 60;

  // ── Description matching ──────────────────────────────────────────────────
  if (desc.includes(q))                   score += 40;

  // ── Category matching ─────────────────────────────────────────────────────
  if (catL.includes(q) || catS.includes(q)) score += 20;

  // ── Per-token scoring ─────────────────────────────────────────────────────
  let tokenHits = 0;
  for (const tok of tokens) {
    if (tok.length < 2) continue;
    const hitLabel = label.includes(tok);
    const hitDesc  = desc.includes(tok);
    const hitPath  = path.includes(tok);
    const hitCat   = catL.includes(tok) || catS.includes(tok);

    if (hitLabel)       { score += 30; tokenHits++; }
    else if (hitDesc)   { score += 15; tokenHits++; }
    else if (hitPath)   { score += 10; tokenHits++; }
    else if (hitCat)    { score +=  5; tokenHits++; }
  }

  // Bonus: all tokens hit
  if (tokens.length > 1 && tokenHits === tokens.length) score += 40;

  return score;
}

// ─── Category color map ───────────────────────────────────────────────────────

const CAT_COLORS: Record<string, string> = {
  nuclear:               "text-teal-400 bg-teal-400/10 border-teal-400/25",
  datacenter:            "text-blue-400 bg-blue-400/10 border-blue-400/25",
  "project-controls":    "text-amber-400 bg-amber-400/10 border-amber-400/25",
  ogp:                   "text-orange-400 bg-orange-400/10 border-orange-400/25",
  civil:                 "text-sky-400 bg-sky-400/10 border-sky-400/25",
  mechanical:            "text-yellow-400 bg-yellow-400/10 border-yellow-400/25",
  computer:              "text-purple-400 bg-purple-400/10 border-purple-400/25",
  "industrial-eng":      "text-green-400 bg-green-400/10 border-green-400/25",
  "industrial-maintenance": "text-rose-400 bg-rose-400/10 border-rose-400/25",
  pipefitters:           "text-cyan-400 bg-cyan-400/10 border-cyan-400/25",
  general:               "text-zinc-400 bg-zinc-400/10 border-zinc-400/25",
};

// ─── GlobalSearch component ───────────────────────────────────────────────────

export default function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [, setLoc] = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef  = useRef<HTMLDivElement>(null);

  // Open on Cmd+K / Ctrl+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen(prev => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Open on custom event from Nav search button
  useEffect(() => {
    const handler = () => { setOpen(true); };
    document.addEventListener("open-global-search", handler);
    return () => document.removeEventListener("open-global-search", handler);
  }, []);

  // Focus input when opened
  useEffect(() => {
    if (open) {
      setQuery("");
      setCursor(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setCursor(0);
  }, []);

  // Compute results
  const results = useMemo(() => {
    if (!query.trim()) return [];
    const tokens = buildTokens(query);
    return ALL_ENTRIES
      .map(entry => ({ entry, score: scoreEntry(entry, query, tokens) }))
      .filter(r => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 9)
      .map(r => r.entry);
  }, [query]);

  // Popular defaults when query is empty
  const defaults = useMemo(() =>
    ALL_ENTRIES.filter(e => [
      "/dcgl-calculator", "/wrs-calculator", "/alara-calculator",
      "/arc-flash-calculator", "/evm-calculator", "/air-sample-calculator",
      "/pue-calculator", "/arc-flash-calculator", "/mda-calculator",
    ].includes(e.path)).slice(0, 6),
  []);

  const items = query.trim() ? results : defaults;

  // Keyboard nav
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") { close(); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); setCursor(c => Math.min(c + 1, items.length - 1)); }
      if (e.key === "ArrowUp")   { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
      if (e.key === "Enter" && items[cursor]) {
        navigateTo(items[cursor]);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, cursor, items, close]);

  // Scroll selected item into view
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${cursor}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  // Reset cursor when results change
  useEffect(() => { setCursor(0); }, [query]);

  function navigateTo(entry: ToolEntry) {
    close();
    if (entry.href) {
      window.location.href = entry.href;
    } else if (entry.path.startsWith("/guardian-qs/")) {
      window.location.assign(entry.path);
    } else {
      setLoc(entry.path);
    }
  }

  function highlight(text: string, q: string): ReactNode {
    if (!q.trim()) return text;
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return text;
    return (
      <>
        {text.slice(0, idx)}
        <mark className="bg-primary/25 text-primary rounded-sm px-0.5">{text.slice(idx, idx + q.length)}</mark>
        {text.slice(idx + q.length)}
      </>
    );
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center pt-[10vh] px-4"
      onMouseDown={e => { if (e.target === e.currentTarget) close(); }}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Panel */}
      <div className="relative w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl shadow-black/60 overflow-hidden">

        {/* Search bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border/50">
          <Search className="w-5 h-5 text-muted-foreground flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={`Search ${KOJIE_TOOLS_UNIQUE_ROUTE_COUNT} catalog tools & features…`}
            className="flex-1 bg-transparent text-sm text-foreground placeholder-muted-foreground/50 outline-none"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-border text-[13px] text-muted-foreground font-mono">
            Esc
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="overflow-y-auto max-h-[420px] p-2">
          {/* Section label */}
          {items.length > 0 && (
            <p className="text-[13px] font-semibold text-muted-foreground uppercase tracking-wider px-2 pb-1.5">
              {query.trim() ? `${items.length} result${items.length !== 1 ? "s" : ""}` : "Popular calculators"}
            </p>
          )}

          {/* No results */}
          {query.trim() && items.length === 0 && (
            <div className="py-10 text-center">
              <p className="text-sm text-muted-foreground">No results for <span className="text-foreground font-medium">"{query}"</span></p>
              <p className="text-xs text-muted-foreground/60 mt-1">Try searching by abbreviation — "wrs", "dcgl", "pue", "evm"…</p>
            </div>
          )}

          {/* Result rows */}
          {items.map((entry, i) => {
            const color = CAT_COLORS[entry.catKey] ?? CAT_COLORS.general;
            const isFocused = i === cursor;
            return (
              <button
                key={`${entry.catKey}-${entry.path}`}
                data-idx={i}
                onClick={() => navigateTo(entry)}
                onMouseEnter={() => setCursor(i)}
                className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-xl transition-colors text-left group ${
                  isFocused ? "bg-primary/10 text-foreground" : "hover:bg-muted/50 text-foreground"
                }`}
              >
                {/* Category badge */}
                <span className={`mt-0.5 text-[13px] font-bold font-mono px-1.5 py-0.5 rounded border flex-shrink-0 leading-none ${color}`}>
                  {entry.catShort === "COMPUTER & ELECTRONICS" ? "COMP" : entry.catShort.length > 10 ? entry.catShort.slice(0, 10) : entry.catShort}
                </span>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium leading-snug truncate">
                    {query.trim() ? highlight(entry.label, query) : entry.label}
                  </p>
                  <p className="text-[13px] text-muted-foreground truncate mt-0.5">
                    {entry.desc.split(" · ").slice(0, 2).join(" · ")}
                  </p>
                </div>

                {/* Arrow */}
                <ChevronRight className={`w-4 h-4 flex-shrink-0 mt-0.5 transition-colors ${isFocused ? "text-primary" : "text-muted-foreground/30 group-hover:text-muted-foreground"}`} />
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 px-4 py-2.5 border-t border-border/50 bg-muted/20">
          <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <kbd className="px-1 py-0.5 rounded border border-border font-mono">↑↓</kbd> navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1 py-0.5 rounded border border-border font-mono">↵</kbd> open
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1 py-0.5 rounded border border-border font-mono">Esc</kbd> close
            </span>
          </div>
          <span className="text-[13px] text-muted-foreground font-mono">267 tools</span>
        </div>
      </div>
    </div>
  );
}
