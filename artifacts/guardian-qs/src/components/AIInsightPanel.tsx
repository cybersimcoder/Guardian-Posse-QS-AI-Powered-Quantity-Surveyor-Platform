/**
 * AIInsightPanel — Kojie AI Partner
 *
 * Redesigned with full personality: Kojie speaks in first person, greets the
 * team with specific observations, and lets users ask follow-up questions inline.
 */

import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAiLoadingMessage, AI_SLOW_MODEL_NOTICE } from "@/lib/aiConfig";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { resolveHubUrl } from "@/lib/hubUrl";
import {
  ChevronDown, ChevronUp, Brain, AlertTriangle, Info,
  Zap, Link2, Calculator, RefreshCw, Send, Sparkles,
  CheckCircle2, ChevronRight, MessageCircle, ArrowUpRight,
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────────
interface Insight    { text: string; severity: "info" | "warn" | "alert"; category?: string; detail?: string }
interface Suggestion { text: string; actionLabel?: string; actionData?: Record<string, string> }
interface CrossLink  { page: string; path: string; label: string; reason: string }
interface Calculator { slug: string; label: string; reason: string; preFill: Record<string, string> }

interface PageIntelligence {
  greeting?:     string;
  summary:       string;
  insights:      Insight[];
  suggestions:   Suggestion[];
  crossLinks:    CrossLink[];
  calculators:   Calculator[];
  autoFill:      Record<string, string>;
  encouragement?: string;
  source?:       "ai" | "fallback";
}

// ── Page labels ────────────────────────────────────────────────────────────────
const PAGE_LABELS: Record<string, string> = {
  risk:              "Risk Register",
  "loop-datasheets": "Loop Datasheets",
  "tag-register":    "SCADA Tag Register",
  "loop-performance":"Loop Performance",
  "motor-assets":    "Motor & Drive Assets",
  oee:               "OEE Dashboard",
  controls:          "Project Controls / EVM",
  cyber:             "Cybersecurity Assessment",
  alara:             "ALARA Dose Tracking",
  claims:            "Progress Claims",
  measurements:      "Measurements & BOQ",
  "monte-carlo":     "Monte Carlo Schedule Risk",
};

// ── Severity styling ──────────────────────────────────────────────────────────
const SEV = {
  alert: {
    border: "border-l-red-500",
    icon:   <AlertTriangle className="h-3.5 w-3.5 text-red-400 shrink-0 mt-0.5" />,
    badge:  "bg-red-500/15 text-red-400 border-red-500/25",
  },
  warn: {
    border: "border-l-yellow-500",
    icon:   <AlertTriangle className="h-3.5 w-3.5 text-yellow-400 shrink-0 mt-0.5" />,
    badge:  "bg-yellow-500/15 text-yellow-300 border-yellow-500/25",
  },
  info: {
    border: "border-l-sky-500",
    icon:   <Info className="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />,
    badge:  "bg-sky-500/15 text-sky-300 border-sky-500/25",
  },
};

// ── Props ─────────────────────────────────────────────────────────────────────
interface Props {
  projectId:    string | number;
  page:         keyof typeof PAGE_LABELS;
  defaultOpen?: boolean;
}

const API_BASE = getApiBase();

// ── Thinking animation lines ───────────────────────────────────────────────────
const THINKING_LINES = [
  "Reviewing your data…",
  "Cross-referencing project context…",
  "Running engineering analysis…",
  "Preparing recommendations…",
];

export default function AIInsightPanel({ projectId, page, defaultOpen = false }: Props) {
  const [, setLocation] = useLocation();
  const [open, setOpen]           = useState(defaultOpen);
  const [refetchKey, setRefetchKey] = useState(0);
  const [expandedInsight, setExpandedInsight] = useState<number | null>(null);
  const [question, setQuestion]   = useState("");
  const [answer, setAnswer]       = useState<string | null>(null);
  const [thinkingLine, setThinkingLine] = useState(0);
  const thinkingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { loadingMessage: aiLoadingMessage } = useAiLoadingMessage(`${API_BASE}/api`, {
    fast: "",
    slow: AI_SLOW_MODEL_NOTICE,
  });

  const { data, isLoading, isFetching } = useQuery<PageIntelligence>({
    queryKey: ["page-intelligence", projectId, page, refetchKey],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/page-intelligence`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({ page }),
      });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    staleTime: 10 * 60 * 1000,
    enabled:   open,
    retry: 1,
  });

  // Clear the thinking animation once data arrives
  useEffect(() => {
    if (data && thinkingRef.current) {
      clearInterval(thinkingRef.current);
      thinkingRef.current = null;
    }
  }, [data]);

  const askMutation = useMutation({
    mutationFn: async (q: string) => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/quick-ask`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({ page, question: q }),
      });
      if (!r.ok) throw new Error("failed");
      const ans = (await r.json()).answer as string;
      setAnswer(ans);
      return ans;
    },
  });

  const loading = isLoading || isFetching;
  const alerts  = data?.insights?.filter(i => i.severity === "alert").length ?? 0;
  const warns   = data?.insights?.filter(i => i.severity === "warn").length  ?? 0;

  const startThinking = () => {
    setThinkingLine(0);
    thinkingRef.current = setInterval(() => {
      setThinkingLine(l => (l + 1) % THINKING_LINES.length);
    }, 1400);
  };

  const handleOpen = () => {
    if (!open) startThinking();
    setOpen(o => !o);
  };

  const handleCalc = (calc: Calculator) => {
    const params = new URLSearchParams({ src: "guardian-qs", ...calc.preFill });
    window.open(resolveHubUrl(`/kojie-tools/calc/${calc.slug}?${params}`), "_blank");
  };

  const handleAsk = () => {
    if (!question.trim() || askMutation.isPending) return;
    setAnswer(null);
    askMutation.mutate(question.trim());
    setQuestion("");
  };

  const pageLabel = PAGE_LABELS[page] ?? page;

  return (
    <div className={cn(
      "mt-6 rounded-xl overflow-hidden transition-all duration-300",
      "border border-primary/20 bg-gradient-to-b from-[#080f18] to-[#060d14]",
      loading && "shadow-[0_0_0_1px_rgba(0,255,200,0.15),0_0_20px_rgba(0,255,200,0.05)]",
    )}>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <button
        onClick={handleOpen}
        className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-white/5 transition-colors"
      >
        {/* Kojie avatar dot */}
        <div className="relative shrink-0">
          <div className="w-7 h-7 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center">
            <Brain className="h-3.5 w-3.5 text-primary" />
          </div>
          {loading && (
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-primary animate-pulse" />
          )}
          {!loading && alerts > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-400" />
          )}
        </div>

        <div className="flex-1 text-left">
          <p className="text-sm font-semibold text-white leading-none">Guardian AI</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {loading ? THINKING_LINES[thinkingLine] : `${pageLabel} Intelligence`}
          </p>
        </div>

        {/* Collapsed badge summary */}
        {!open && data && (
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
            {data.source === "ai" && (
              <Badge className="text-[10px] px-1.5 py-0 h-4 bg-primary/10 text-primary border-primary/20">
                GPT-5
              </Badge>
            )}
          </div>
        )}

        {!open && !data && (
          <span className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Sparkles className="h-3 w-3" /> Ask AI
          </span>
        )}

        {open
          ? <ChevronUp className="h-4 w-4 text-white/30 shrink-0" />
          : <ChevronDown className="h-4 w-4 text-white/30 shrink-0" />
        }
      </button>

      {/* ── Body ───────────────────────────────────────────────────────────── */}
      {open && (
        <div className="border-t border-primary/10 p-4 space-y-5">

          {/* ── Greeting (Kojie speaks) ─────────────────────────────────── */}
          {loading ? (
            <div className="space-y-2 p-3 rounded-xl bg-primary/5 border border-primary/10">
              <Skeleton className="h-4 w-full bg-primary/10" />
              <Skeleton className="h-4 w-4/5 bg-primary/10" />
              <p className="text-[11px] text-primary/40 mt-1 animate-pulse">
                {THINKING_LINES[thinkingLine]}
              </p>
              {aiLoadingMessage && (
                <p className="text-[11px] text-amber-400 mt-1">
                  {aiLoadingMessage}
                </p>
              )}
            </div>
          ) : data?.greeting ? (
            <div className="relative p-3.5 rounded-xl bg-primary/5 border border-primary/15">
              {/* Kojie "speaking" indicator */}
              <div className="flex items-center gap-1.5 mb-2">
                <span className="text-[10px] font-semibold text-primary/60 uppercase tracking-wider">AI</span>
                <div className="flex gap-0.5">
                  <span className="w-1 h-1 rounded-full bg-primary/40" />
                  <span className="w-1 h-1 rounded-full bg-primary/30" />
                  <span className="w-1 h-1 rounded-full bg-primary/20" />
                </div>
              </div>
              <p className="text-sm text-white/90 leading-relaxed font-medium">{data.greeting}</p>
              {data.summary && data.summary !== data.greeting && (
                <p className="text-xs text-white/50 mt-2 leading-relaxed italic border-t border-white/10 pt-2">{data.summary}</p>
              )}
            </div>
          ) : data?.summary ? (
            <div className="p-3 rounded-xl bg-primary/5 border border-primary/15">
              <p className="text-sm text-white/80 leading-relaxed italic">{data.summary}</p>
            </div>
          ) : null}

          {/* ── Refresh button ──────────────────────────────────────────── */}
          <div className="flex justify-between items-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/20 flex items-center gap-1.5">
              <Zap className="h-3 w-3" /> Analysis
            </p>
            <button
              onClick={() => { setRefetchKey(k => k + 1); startThinking(); }}
              disabled={loading}
              className="flex items-center gap-1 text-[11px] text-white/30 hover:text-primary transition-colors disabled:opacity-40"
            >
              <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
              Refresh
            </button>
          </div>

          {/* ── Insights ───────────────────────────────────────────────── */}
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full bg-white/8 rounded-lg" />)}
            </div>
          ) : data?.insights?.length ? (
            <div className="space-y-2">
              {data.insights.map((ins, i) => {
                const sev = SEV[ins.severity] ?? SEV.info;
                const isExpanded = expandedInsight === i;
                return (
                  <div
                    key={i}
                    className={cn(
                      "rounded-lg bg-white/4 border-l-2 transition-all duration-200",
                      sev.border,
                      ins.detail ? "cursor-pointer hover:bg-white/6" : "",
                    )}
                    onClick={() => ins.detail && setExpandedInsight(isExpanded ? null : i)}
                  >
                    <div className="flex gap-2.5 p-2.5">
                      {sev.icon}
                      <span className="text-sm text-white/80 leading-snug flex-1">{ins.text}</span>
                      <div className="flex items-start gap-1.5 shrink-0">
                        {ins.category && (
                          <Badge className={cn("text-[10px] px-1.5 py-0 h-4 border", sev.badge)}>
                            {ins.category}
                          </Badge>
                        )}
                        {ins.detail && (
                          <ChevronRight className={cn("h-3.5 w-3.5 text-white/20 mt-0.5 transition-transform", isExpanded && "rotate-90")} />
                        )}
                      </div>
                    </div>
                    {ins.detail && isExpanded && (
                      <div className="px-2.5 pb-2.5 pl-9">
                        <p className="text-xs text-white/50 leading-relaxed">{ins.detail}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* ── Suggestions ────────────────────────────────────────────── */}
          {!loading && data?.suggestions?.length ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/20 flex items-center gap-1.5">
                <CheckCircle2 className="h-3 w-3" /> Recommended Actions
              </p>
              {data.suggestions.map((s, i) => (
                <div key={i} className="flex items-start gap-3 p-2.5 rounded-lg bg-white/4 hover:bg-white/6 transition-colors">
                  <span className="text-primary font-bold text-sm shrink-0 leading-snug mt-0.5">{i + 1}</span>
                  <p className="text-sm text-white/75 leading-snug flex-1">{s.text}</p>
                  {s.actionLabel && (
                    <button className="shrink-0 px-2 py-0.5 rounded text-[11px] bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors">
                      {s.actionLabel}
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : null}

          {/* ── Cross-page links ────────────────────────────────────────── */}
          {!loading && data?.crossLinks?.length ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/20 flex items-center gap-1.5">
                <Link2 className="h-3 w-3" /> Connected Pages
              </p>
              <div className="space-y-1.5">
                {data.crossLinks.map((cl, i) => (
                  <button
                    key={i}
                    onClick={() => setLocation(`/projects/${projectId}/${cl.path}`)}
                    className="w-full flex items-start gap-2.5 p-2.5 rounded-lg bg-white/4 hover:bg-primary/8 border border-white/6 hover:border-primary/20 transition-all text-left group"
                  >
                    <Link2 className="h-3.5 w-3.5 text-primary/60 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white/80 group-hover:text-primary transition-colors">{cl.label}</p>
                      <p className="text-xs text-white/40 mt-0.5 leading-snug">{cl.reason}</p>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-white/20 group-hover:text-primary shrink-0 mt-0.5 transition-colors" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* ── Calculator shortcuts ────────────────────────────────────── */}
          {!loading && data?.calculators?.length ? (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/20 flex items-center gap-1.5">
                <Calculator className="h-3 w-3" /> Relevant Calculators
              </p>
              <div className="flex flex-wrap gap-2">
                {data.calculators.map((c, i) => (
                  <button
                    key={i}
                    onClick={() => handleCalc(c)}
                    title={c.reason}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs bg-primary/8 hover:bg-primary/15 border border-primary/20 hover:border-primary/40 text-primary/80 hover:text-primary transition-all"
                  >
                    <Calculator className="h-3 w-3" />
                    {c.label}
                    <ArrowUpRight className="h-2.5 w-2.5 opacity-60" />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* ── Encouragement ──────────────────────────────────────────── */}
          {!loading && data?.encouragement && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-green-500/5 border border-green-500/15">
              <Sparkles className="h-3.5 w-3.5 text-green-400 shrink-0 mt-0.5" />
              <p className="text-xs text-green-300/80 leading-relaxed">{data.encouragement}</p>
            </div>
          )}

          {/* ── Ask Kojie ──────────────────────────────────────────────── */}
          <div className="pt-1 border-t border-white/8 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/20 flex items-center gap-1.5">
              <MessageCircle className="h-3 w-3" /> Ask AI
            </p>
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={question}
                onChange={e => setQuestion(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleAsk()}
                placeholder={`Ask about this ${pageLabel.toLowerCase()}…`}
                maxLength={600}
                className="flex-1 px-3 py-2 text-sm bg-white/6 border border-white/12 rounded-lg text-white/80 placeholder:text-white/25 focus:outline-none focus:border-primary/40 focus:ring-1 focus:ring-primary/20 transition-colors"
              />
              <button
                onClick={handleAsk}
                disabled={!question.trim() || askMutation.isPending}
                className="px-3 py-2 rounded-lg bg-primary/15 hover:bg-primary/25 border border-primary/25 text-primary disabled:opacity-40 transition-all"
              >
                {askMutation.isPending
                  ? <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  : <Send className="h-3.5 w-3.5" />
                }
              </button>
            </div>

            {/* Answer */}
            {askMutation.isPending && (
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/10">
                <div className="flex items-center gap-2">
                  <div className="flex gap-0.5">
                    {[0, 1, 2].map(i => (
                      <span
                        key={i}
                        className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce"
                        style={{ animationDelay: `${i * 0.15}s` }}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-primary/50">AI is thinking…</span>
                </div>
                {aiLoadingMessage && (
                  <p className="text-[11px] text-amber-400 mt-1.5">
                    {aiLoadingMessage}
                  </p>
                )}
              </div>
            )}
            {answer && !askMutation.isPending && (
              <div className="p-3 rounded-lg bg-primary/5 border border-primary/15">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span className="text-[10px] font-semibold text-primary/60 uppercase tracking-wider">AI</span>
                </div>
                <p className="text-sm text-white/85 leading-relaxed">{answer}</p>
              </div>
            )}
          </div>

          {/* Footer */}
          {!loading && data && (
            <div className="flex justify-between items-center text-[10px] text-white/20">
              <span>Guardian QS · AI Partner</span>
              <span>{data.source === "ai" ? "Powered by GPT-5" : "Static mode · Connect AI for live analysis"}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
