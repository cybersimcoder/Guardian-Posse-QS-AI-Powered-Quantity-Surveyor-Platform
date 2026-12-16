/**
 * Nuclear Calculator AI Interpreter Panel
 *
 * Drop into any Kojie Tools nuclear calculator. Pass the calculator slug,
 * the raw inputs, and the computed outputs. Returns an AI interpretation in
 * NRC/MARSSIM regulatory language with actionable findings.
 */

import { useState } from "react";
import { Atom, AlertTriangle, Info, XCircle, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";
import { Link } from "wouter";
import { safeFetchJson } from "@/lib/aiFetch";
import { useIsLocalAiMode } from "@/lib/aiConfig";
import { useJacobCloudAssistant } from "@workspace/jacob-shell";

const BASE = ((import.meta as any).env?.BASE_URL ?? "").replace(/\/$/, "");
const API_BASE = import.meta.env.PROD ? "" : BASE.replace("/kojie-tools", "/api-server");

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
  calculator: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
}

const SEVERITY_CONFIG = {
  info:     { icon: Info,          label: "NOTE",     border: "border-orange-500/30",  bg: "bg-orange-500/5",    text: "text-orange-400",    badge: "bg-orange-500/10 text-orange-400 border-orange-500/30" },
  warning:  { icon: AlertTriangle, label: "WARNING",  border: "border-yellow-500/40", bg: "bg-yellow-500/5", text: "text-yellow-400",   badge: "bg-yellow-500/10 text-yellow-400 border-yellow-500/30" },
  critical: { icon: XCircle,       label: "CRITICAL", border: "border-red-500/40",   bg: "bg-red-500/5",     text: "text-red-400",     badge: "bg-red-500/10 text-red-400 border-red-500/30" },
};

export default function NuclearAIPanel({ calculator, inputs, outputs }: Props) {
  const [result, setResult]   = useState<ReviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [open, setOpen]       = useState(true);
  const isLocalAiMode = useIsLocalAiMode(`${API_BASE}/api`);
  const cloudAssistant = useJacobCloudAssistant();

  async function runReview() {
    setLoading(true);
    setError(null);
    try {
      const data = await safeFetchJson<ReviewResult>(
        `${API_BASE}/api/nuclear-ai`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ calculator, inputs, outputs }),
        },
      );
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "AI interpretation failed");
    } finally {
      setLoading(false);
    }
  }

  if (cloudAssistant) return cloudAssistant({
    workflow: "calculator-nuclear", title: "AI Regulatory Interpreter · Cloud",
    calculator, context: JSON.stringify({ calculator, inputs, outputs }, null, 2),
  });

  const hasCritical = result?.findings.some(f => f.severity === "critical");
  const hasWarning  = result?.findings.some(f => f.severity === "warning");
  const headerColor = hasCritical ? "text-red-400" : hasWarning ? "text-yellow-400" : result ? "text-orange-400" : "text-muted-foreground";

  return (
    <div className="border border-border rounded-md bg-card overflow-hidden">
      <button
        className="flex items-center justify-between w-full p-4 hover:bg-muted/30 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-2">
          <Atom className={`w-4 h-4 ${headerColor}`} />
          <span className={`font-semibold text-sm ${headerColor}`}>AI Regulatory Interpreter</span>
          {result && (
            <span className={`text-[13px] font-mono px-2 py-0.5 rounded border ${hasCritical ? SEVERITY_CONFIG.critical.badge : hasWarning ? SEVERITY_CONFIG.warning.badge : SEVERITY_CONFIG.info.badge}`}>
              {result.findings.length} {result.findings.length === 1 ? "finding" : "findings"}
            </span>
          )}
        </div>
        {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </button>

      {open && (
        <div className="border-t border-border p-4 space-y-4">
          {!result && !loading && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <p className="text-sm text-muted-foreground flex-1">
                Get an NRC regulatory interpretation of your result — MARSSIM guidance, margin analysis, and next-step recommendations from a senior Health Physicist.
              </p>
              <button
                onClick={runReview}
                className="shrink-0 px-4 py-2 bg-orange-600 hover:bg-orange-500 text-white font-semibold text-sm transition-colors rounded"
              >
                Interpret Result →
              </button>
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-3 py-2">
              <div className="w-4 h-4 border-2 border-orange-500 border-t-transparent rounded-full animate-spin shrink-0" />
              <span className="text-sm text-muted-foreground">
                {isLocalAiMode
                  ? "Interpreting result… running on a local AI model, this can take up to 2 minutes."
                  : "Interpreting result against NUREG-1757, 10 CFR 20, MARSSIM…"}
              </span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400">
              <XCircle className="w-4 h-4 shrink-0" />
              {error}
              <button onClick={runReview} className="ml-auto text-orange-400 hover:underline text-sm">Retry</button>
            </div>
          )}

          {result && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground border-l-2 border-orange-500/50 pl-3 italic leading-relaxed">
                {result.summary}
              </p>

              <div className="space-y-2">
                {result.findings.map((f, i) => {
                  const cfg = SEVERITY_CONFIG[f.severity] ?? SEVERITY_CONFIG.info;
                  const Icon = cfg.icon;
                  return (
                    <div key={i} className={`border ${cfg.border} ${cfg.bg} p-3 rounded space-y-1`}>
                      <div className="flex items-start gap-2">
                        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${cfg.text}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-[13px] font-semibold border px-1.5 py-0.5 rounded ${cfg.badge}`}>
                              {cfg.label}
                            </span>
                            <span className="text-sm font-semibold text-foreground">{f.title}</span>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{f.body}</p>
                          {f.relatedTool && (
                            <Link
                              href={f.relatedTool}
                              className="inline-flex items-center gap-1 mt-1.5 text-xs text-orange-400 hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Run {f.relatedTool.replace("/", "").replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())} →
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
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Re-interpret ↺
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
