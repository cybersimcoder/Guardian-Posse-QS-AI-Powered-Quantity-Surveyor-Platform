/**
 * AIInsightPanel
 *
 * Shared AI intelligence panel that drops into any Guardian QS project page.
 * Calls POST /api/projects/:id/page-intelligence with the page key,
 * then renders insights, suggestions, cross-page links, and calculator shortcuts.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ChevronDown, ChevronUp, Brain, AlertTriangle, Info,
  Zap, Link2, Calculator, RefreshCw,
} from "lucide-react";

// ── Types matching the backend response ───────────────────────────────────────
interface Insight    { text: string; severity: "info" | "warn" | "alert"; category?: string }
interface Suggestion { text: string; actionLabel?: string; actionData?: Record<string,string> }
interface CrossLink  { page: string; path: string; label: string; reason: string }
interface Calculator { slug: string; label: string; reason: string; preFill: Record<string,string> }

interface PageIntelligence {
  summary:      string;
  insights:     Insight[];
  suggestions:  Suggestion[];
  crossLinks:   CrossLink[];
  calculators:  Calculator[];
  autoFill:     Record<string,string>;
  source?:      "ai" | "fallback";
}

// ── Page key → display label ──────────────────────────────────────────────────
const PAGE_LABELS: Record<string, string> = {
  risk:              "Risk Register",
  "loop-datasheets": "Loop Datasheets",
  "tag-register":    "SCADA Tag Register",
  "loop-performance":"Loop Performance",
  "motor-assets":    "Motor & Drive Assets",
  oee:               "OEE Dashboard",
  controls:          "Project Controls / EVM",
  cyber:             "Cybersecurity Assessment",
};

// ── Severity helpers ──────────────────────────────────────────────────────────
function severityIcon(s: Insight["severity"]) {
  if (s === "alert") return <AlertTriangle className="h-3.5 w-3.5 text-red-400 shrink-0 mt-0.5" />;
  if (s === "warn")  return <AlertTriangle className="h-3.5 w-3.5 text-yellow-400 shrink-0 mt-0.5" />;
  return <Info className="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />;
}
function severityBorder(s: Insight["severity"]) {
  if (s === "alert") return "border-l-red-500";
  if (s === "warn")  return "border-l-yellow-500";
  return "border-l-sky-500";
}
function alertCount(insights: Insight[]) {
  return insights.filter(i => i.severity === "alert").length;
}
function warnCount(insights: Insight[]) {
  return insights.filter(i => i.severity === "warn").length;
}

// ── Props ─────────────────────────────────────────────────────────────────────
interface Props {
  projectId: string | number;
  page: keyof typeof PAGE_LABELS;
  /** Optional — default is collapsed */
  defaultOpen?: boolean;
}

const API_BASE = getApiBase();

export default function AIInsightPanel({ projectId, page, defaultOpen = false }: Props) {
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(defaultOpen);
  const [refetchKey, setRefetchKey] = useState(0);

  const { data, isLoading, isFetching } = useQuery<PageIntelligence>({
    queryKey: ["page-intelligence", projectId, page, refetchKey],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/page-intelligence`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ page }),
      });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    staleTime: 10 * 60 * 1000,
    enabled: open,          // only fetch when panel is open
    retry: 1,
  });

  const alerts  = data ? alertCount(data.insights) : 0;
  const warns   = data ? warnCount(data.insights)  : 0;
  const loading = isLoading || isFetching;

  const handleCalc = (calc: Calculator) => {
    const params = new URLSearchParams({ src: "guardian-qs", ...calc.preFill });
    window.open(`/kojie-tools/calc/${calc.slug}?${params}`, "_blank");
  };

  return (
    <div className="mt-6 rounded-xl border border-white/10 bg-[#0d1117] overflow-hidden">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
      >
        <Brain className="h-4 w-4 text-primary shrink-0" />
        <span className="text-sm font-semibold text-white/90 flex-1 text-left">
          AI Intelligence — {PAGE_LABELS[page] ?? page}
        </span>

        {/* Badge summary when collapsed */}
        {!open && (
          <div className="flex gap-1.5 items-center">
            {alerts > 0 && (
              <Badge variant="destructive" className="text-[10px] px-1.5 py-0 h-4">
                {alerts} alert{alerts > 1 ? "s" : ""}
              </Badge>
            )}
            {warns > 0 && (
              <Badge className="text-[10px] px-1.5 py-0 h-4 bg-yellow-500/20 text-yellow-300 border-yellow-500/30">
                {warns} warn{warns > 1 ? "s" : ""}
              </Badge>
            )}
            {data?.source === "ai" && (
              <Badge className="text-[10px] px-1.5 py-0 h-4 bg-primary/10 text-primary border-primary/20">
                GPT-4o
              </Badge>
            )}
          </div>
        )}

        {open ? (
          <ChevronUp className="h-4 w-4 text-white/40" />
        ) : (
          <ChevronDown className="h-4 w-4 text-white/40" />
        )}
      </button>

      {/* ── Body ───────────────────────────────────────────────────────────── */}
      {open && (
        <div className="border-t border-white/10 p-4 space-y-4">

          {/* Summary + refresh */}
          <div className="flex items-start justify-between gap-3">
            {loading ? (
              <Skeleton className="h-4 w-3/4 bg-white/10" />
            ) : (
              <p className="text-sm text-white/60 italic">{data?.summary}</p>
            )}
            <button
              onClick={() => setRefetchKey(k => k + 1)}
              disabled={loading}
              className="shrink-0 p-1.5 rounded hover:bg-white/10 text-white/40 hover:text-primary transition-colors disabled:opacity-40"
              title="Refresh AI analysis"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          {/* ── Insights ──────────────────────────────────────────────────── */}
          {loading ? (
            <div className="space-y-2">
              {[1,2,3].map(i => <Skeleton key={i} className="h-10 w-full bg-white/10" />)}
            </div>
          ) : data?.insights?.length ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/30">
                <Zap className="h-3 w-3" /> Insights
              </div>
              {data.insights.map((ins, i) => (
                <div
                  key={i}
                  className={`flex gap-2 p-2.5 rounded-lg bg-white/5 border-l-2 ${severityBorder(ins.severity)}`}
                >
                  {severityIcon(ins.severity)}
                  <span className="text-sm text-white/75 leading-snug">{ins.text}</span>
                  {ins.category && (
                    <Badge className="ml-auto shrink-0 text-[10px] px-1.5 py-0 h-4 bg-white/10 text-white/50 border-white/10 self-start">
                      {ins.category}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          ) : null}

          {/* ── Suggestions ───────────────────────────────────────────────── */}
          {!loading && data?.suggestions?.length ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/30">
                <AlertTriangle className="h-3 w-3" /> Suggested Actions
              </div>
              <ul className="space-y-1.5">
                {data.suggestions.map((s, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-white/65 leading-snug">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary/60 shrink-0" />
                    {s.text}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* ── Cross-page links ───────────────────────────────────────────── */}
          {!loading && data?.crossLinks?.length ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/30">
                <Link2 className="h-3 w-3" /> Connected Pages
              </div>
              <div className="flex flex-wrap gap-2">
                {data.crossLinks.map((cl, i) => (
                  <button
                    key={i}
                    onClick={() => setLocation(`/projects/${projectId}/${cl.path}`)}
                    title={cl.reason}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-white/5 hover:bg-primary/10 border border-white/10 hover:border-primary/30 text-white/60 hover:text-primary transition-colors"
                  >
                    <Link2 className="h-3 w-3" />
                    {cl.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* ── Calculator shortcuts ───────────────────────────────────────── */}
          {!loading && data?.calculators?.length ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/30">
                <Calculator className="h-3 w-3" /> Relevant Calculators
              </div>
              <div className="flex flex-wrap gap-2">
                {data.calculators.map((c, i) => (
                  <button
                    key={i}
                    onClick={() => handleCalc(c)}
                    title={c.reason}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-primary/10 hover:bg-primary/20 border border-primary/20 text-primary transition-colors"
                  >
                    <Calculator className="h-3 w-3" />
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* AI source badge */}
          {!loading && data && (
            <div className="flex justify-end">
              <span className="text-[10px] text-white/25">
                {data.source === "ai" ? "Powered by GPT-4o · Guardian AI" : "Static defaults · Add AI key for live analysis"}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
