/**
 * ZeroClawComplianceScorecard — guardian-qs
 *
 * Per-vertical compliance progress toward 100% goal.
 * Fetches GET /zeroclaw/train/status and shows expandable rows
 * with category coverage detail + quick "Train ↗" buttons.
 */

import { useState, useEffect, useCallback } from "react";
import { Target, ChevronDown, ChevronUp } from "lucide-react";
import { getApiBase } from "@/lib/api";

interface CategoryItem { key: string; label: string }

interface VerticalStatus {
  id:       string;
  label:    string;
  score:    number;
  required: CategoryItem[];
  covered:  CategoryItem[];
  missing:  CategoryItem[];
  docCount: number;
}

interface ScorecardStatus {
  ok:         boolean;
  verticals:  VerticalStatus[];
  totalScore: number;
  chainHead:  string;
  ts:         string;
}

const VERTICAL_ICONS: Record<string, string> = {
  nuclear:   "☢",
  defense:   "⚓",
  drone:     "✈",
  grid:      "⚡",
  legal:     "⚖",
  logistics: "📦",
  space:     "🛰",
};

function scoreColor(score: number): string {
  if (score === 100) return "bg-emerald-400";
  if (score >= 67)  return "bg-yellow-400";
  if (score >= 34)  return "bg-amber-400";
  return "bg-rose-500";
}

function scoreFg(score: number): string {
  if (score === 100) return "text-emerald-400";
  if (score >= 67)  return "text-yellow-400";
  if (score >= 34)  return "text-amber-400";
  return "text-rose-400";
}

interface Props {
  onTrainClick?: (verticalId: string, missingCategory?: string) => void;
  refreshKey?:   number;
}

export function ZeroClawComplianceScorecard({ onTrainClick, refreshKey }: Props) {
  const apiBase = getApiBase();
  const [data,    setData]    = useState<ScorecardStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const load = useCallback(() => {
    fetch(`${apiBase}/api/zeroclaw/train/status`)
      .then(r => r.json())
      .then(d => { if (d.ok) setData(d); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [apiBase]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const toggleExpand = (id: string) =>
    setExpanded(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  if (loading) return (
    <div className="rounded-xl border border-border/40 bg-card/40 overflow-hidden animate-pulse">
      <div className="h-10 bg-muted/20 border-b border-border/30" />
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} className="h-12 border-t border-border/20 bg-muted/5" />
      ))}
    </div>
  );

  if (!data?.ok) return null;

  const allAt100  = data.verticals.every(v => v.score === 100);
  const totalDone = data.verticals.filter(v => v.score === 100).length;

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border/40 bg-muted/20 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-cyan-400" />
          <span className="text-sm font-mono font-bold text-foreground/90">Compliance Scorecard</span>
          <span className="text-xs font-mono text-muted-foreground/60">Goal: 100% all verticals</span>
        </div>
        <div className="flex items-center gap-3">
          <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded border ${allAt100 ? "text-emerald-400 border-emerald-500/40 bg-emerald-500/10" : "text-amber-400 border-amber-500/40 bg-amber-500/10"}`}>
            {allAt100 ? "✓ ALL COMPLETE" : `${totalDone}/7 complete`}
          </span>
          <span className={`text-lg font-mono font-black ${scoreFg(data.totalScore)}`}>
            {data.totalScore}%
          </span>
        </div>
      </div>

      {/* Overall progress */}
      <div className="px-4 py-2 border-b border-border/20 bg-muted/10">
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono text-muted-foreground/60 w-12">overall</span>
          <div className="flex-1 h-2 bg-muted/30 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${scoreColor(data.totalScore)}`}
              style={{ width: `${data.totalScore}%` }}
            />
          </div>
          <span className={`text-xs font-mono font-bold w-10 text-right ${scoreFg(data.totalScore)}`}>
            {data.totalScore}%
          </span>
        </div>
      </div>

      {/* Vertical rows */}
      <div className="divide-y divide-border/20">
        {data.verticals.map(v => {
          const isExpanded = expanded.has(v.id);
          return (
            <div key={v.id}>
              <div className="px-4 py-3 flex items-center gap-3">
                {/* Icon + label */}
                <span className="text-base w-6 text-center shrink-0">{VERTICAL_ICONS[v.id] ?? "•"}</span>
                <div className="w-32 shrink-0">
                  <div className="text-xs font-mono font-semibold text-foreground/80 leading-none">{v.label}</div>
                  <div className="text-[9px] font-mono text-muted-foreground/50 mt-0.5">{v.docCount} doc{v.docCount !== 1 ? "s" : ""}</div>
                </div>

                {/* Progress bar */}
                <div className="flex-1 h-2 bg-muted/30 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${scoreColor(v.score)}`}
                    style={{ width: `${v.score}%` }}
                  />
                </div>

                {/* Score */}
                <span className={`text-xs font-mono font-bold w-10 text-right shrink-0 ${scoreFg(v.score)}`}>
                  {v.score === 100 ? "✓ 100%" : `${v.score}%`}
                </span>

                {/* Gap badge */}
                {v.missing.length > 0 && (
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-rose-500/30 bg-rose-500/8 text-rose-400 shrink-0 hidden sm:block">
                    {v.missing.length} missing
                  </span>
                )}

                {/* Train button */}
                {v.score < 100 && (
                  <button
                    onClick={() => onTrainClick?.(v.id, v.missing[0]?.key)}
                    className="text-[10px] font-mono px-2.5 py-1 rounded border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    Train ↗
                  </button>
                )}

                {/* Expand */}
                <button
                  onClick={() => toggleExpand(v.id)}
                  className="text-muted-foreground/40 hover:text-muted-foreground transition-colors shrink-0"
                >
                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Expanded category detail */}
              {isExpanded && (
                <div className="px-4 pb-3 bg-muted/5">
                  <div className="flex flex-wrap gap-1.5">
                    {v.required.map(c => {
                      const isCovered = v.covered.some(cc => cc.key === c.key);
                      return (
                        <button
                          key={c.key}
                          onClick={() => !isCovered && onTrainClick?.(v.id, c.key)}
                          className={`text-[10px] font-mono px-2 py-1 rounded border transition-colors ${
                            isCovered
                              ? "border-emerald-500/30 bg-emerald-500/8 text-emerald-400 cursor-default"
                              : "border-rose-500/30 bg-rose-500/8 text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                          }`}
                        >
                          {isCovered ? "✓" : "✗"} {c.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="px-4 py-2 border-t border-border/30 bg-background/30 flex items-center justify-between">
        <span className="text-[9px] font-mono text-muted-foreground/40">
          chain: {data.chainHead}
        </span>
        <span className="text-[9px] font-mono text-muted-foreground/40">
          updated {new Date(data.ts).toLocaleTimeString()}
        </span>
      </div>
    </div>
  );
}
