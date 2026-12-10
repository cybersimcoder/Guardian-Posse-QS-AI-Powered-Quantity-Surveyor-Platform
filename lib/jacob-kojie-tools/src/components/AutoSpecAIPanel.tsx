/**
 * AutoSpec AI Engineering Advisor Panel
 *
 * Drop into any calculator page. Supports two modes:
 *   1. Full mode (older tools): Pass calculator slug + inputs + outputs for rich AI review.
 *   2. Context mode (newer tools): Pass a context string describing the calculation domain.
 *
 * The panel sends data to /api/autospec-ai and displays a senior-engineer peer
 * review with severity-coded findings.
 */

import { useState } from "react";
import { Cpu, AlertTriangle, Info, XCircle, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { Link } from "wouter";
import { safeFetchJson } from "@/lib/aiFetch";
import { useIsLocalAiMode } from "@/lib/aiConfig";
import { useJacobCloudAssistant } from "@workspace/jacob-shell";

const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
const API_BASE = BASE.replace("/autospec", "/api-server");

interface Finding {
  severity: "info" | "warning" | "critical";
  title: string;
  body: string;
  relatedTool?: string;
}

interface ReviewResult {
  summary: string;
  findings: Finding[];
}

interface Props {
  calculator?: string;
  inputs?: Record<string, unknown>;
  outputs?: Record<string, unknown>;
  context?: string;
  /** Optional human-readable tool label (callers may pass for self-documentation; not currently rendered) */
  toolName?: string;
  /** Optional tool slug (callers may pass for self-documentation; not currently rendered) */
  toolId?: string;
}

const SEVERITY_CONFIG = {
  info:     { icon: Info,          label: "NOTE",     border: "border-primary/30",  bg: "bg-primary/5",    text: "text-primary",     badge: "bg-primary/10 text-primary border-primary/30" },
  warning:  { icon: AlertTriangle, label: "WARNING",  border: "border-yellow-500/40", bg: "bg-yellow-500/5", text: "text-yellow-400",   badge: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30" },
  critical: { icon: XCircle,       label: "CRITICAL", border: "border-red-500/40",  bg: "bg-red-500/5",    text: "text-red-400",     badge: "bg-red-500/10 text-red-400 border-red-500/30" },
};

export default function AutoSpecAIPanel({ calculator, inputs, outputs, context, toolName, toolId }: Props) {
  const [result, setResult]   = useState<ReviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [open, setOpen]       = useState(true);

  const isContextMode = !calculator && !!context;
  const isLocalAiMode = useIsLocalAiMode(`${API_BASE}/api`);
  const cloudAssistant = useJacobCloudAssistant();

  const loadingMessage = isLocalAiMode
    ? "Reviewing… running on a local AI model, this can take up to 2 minutes."
    : isContextMode
    ? "Reviewing against applicable process & safety standards…"
    : "Reviewing against NEMA, IEEE, NEC standards…";

  async function runReview() {
    setLoading(true);
    setError(null);
    try {
      const body = isContextMode
        ? { context }
        : { calculator, inputs, outputs };

      const data = await safeFetchJson<ReviewResult>(
        `${API_BASE}/api/autospec-ai`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "AI review failed");
    } finally {
      setLoading(false);
    }
  }

  if (cloudAssistant) return cloudAssistant({
    workflow: "calculator-engineering", title: "AI Engineering Review · Cloud",
    calculator: calculator ?? toolId,
    context: JSON.stringify({ calculator: calculator ?? toolId, toolName, inputs, outputs, context }, null, 2),
  });

  const hasCritical = result?.findings.some(f => f.severity === "critical");
  const hasWarning  = result?.findings.some(f => f.severity === "warning");
  const headerColor = hasCritical ? "text-red-400" : hasWarning ? "text-yellow-400" : result ? "text-primary" : "text-muted-foreground";

  return (
    <div className="border border-border bg-card">
      <button
        className="flex items-center justify-between w-full p-4 hover:bg-muted/30 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-2">
          <Cpu className={`w-4 h-4 ${headerColor}`} />
          <span className={`font-mono text-sm font-bold ${headerColor}`}>AI ENGINEERING REVIEW</span>
          {result && (
            <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${hasCritical ? SEVERITY_CONFIG.critical.badge : hasWarning ? SEVERITY_CONFIG.warning.badge : SEVERITY_CONFIG.info.badge}`}>
              {result.findings.length} {result.findings.length === 1 ? "FINDING" : "FINDINGS"}
            </span>
          )}
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </button>

      {open && (
        <div className="border-t border-border p-4 space-y-4">
          {!result && !loading && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <p className="text-xs font-mono text-muted-foreground flex-1">
                Get a senior-engineer peer review of your sizing — standard citations, flagged concerns, cross-tool recommendations.
              </p>
              <button
                onClick={runReview}
                className="shrink-0 px-4 py-2 bg-primary text-primary-foreground font-mono text-xs font-bold hover:opacity-90 transition-opacity rounded-sm"
              >
                RUN AI REVIEW →
              </button>
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-3 py-2">
              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin shrink-0" />
              <span className="text-xs font-mono text-muted-foreground">{loadingMessage}</span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 text-xs font-mono text-red-400">
              <XCircle className="w-3.5 h-3.5 shrink-0" />
              {error}
              <button onClick={runReview} className="ml-auto text-primary hover:underline">Retry</button>
            </div>
          )}

          {result && (
            <div className="space-y-3">
              <p className="text-xs font-mono text-muted-foreground border-l-2 border-primary/40 pl-3 italic">
                {result.summary}
              </p>

              <div className="space-y-2">
                {result.findings.map((f, i) => {
                  const cfg = SEVERITY_CONFIG[f.severity] ?? SEVERITY_CONFIG.info;
                  const Icon = cfg.icon;
                  return (
                    <div key={i} className={`border ${cfg.border} ${cfg.bg} p-3 rounded-sm space-y-1`}>
                      <div className="flex items-start gap-2">
                        <Icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${cfg.text}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-[10px] font-mono font-bold border px-1.5 py-0.5 rounded ${cfg.badge}`}>
                              {cfg.label}
                            </span>
                            <span className="text-xs font-mono font-bold text-foreground">{f.title}</span>
                          </div>
                          <p className="text-xs font-mono text-muted-foreground mt-1 leading-relaxed">{f.body}</p>
                          {f.relatedTool && (
                            <Link
                              href={f.relatedTool}
                              className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-mono text-primary hover:underline"
                            >
                              <ExternalLink className="w-2.5 h-2.5" />
                              Run {f.relatedTool.replace("/", "").replace(/-/g, " ").toUpperCase()} →
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={runReview}
                className="text-[10px] font-mono text-muted-foreground hover:text-foreground transition-colors"
              >
                Re-run review ↺
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
