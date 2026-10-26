/**
 * AIAssistButton
 *
 * A self-contained AI drafting button that can be attached to any
 * narrative textarea in the document builders. Sends the section context
 * to /api/document-assist and shows the draft in a non-modal overlay
 * with Accept / Discard / Regenerate actions.
 *
 * Usage:
 *   <AIAssistButton
 *     documentType="psdar"
 *     sectionId="generalDescription"
 *     fieldLabel="D&D Activities Overview"
 *     currentContent={generalDescription}
 *     onApply={(draft) => setGeneralDescription(draft)}
 *   />
 */

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { safeFetchJson } from "@/lib/aiFetch";
import { useEscalatingAiLoadingMessage } from "@/lib/aiConfig";
import { Sparkles, X, Check, RefreshCw, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface AIAssistButtonProps {
  documentType: string;
  sectionId: string;
  fieldLabel: string;
  currentContent?: string;
  onApply: (draft: string) => void;
  className?: string;
  projectId?: number | null;
}

interface AssistResult {
  draft: string;
  confidence: "high" | "medium" | "low";
  dataUsed: string[];
  missingData: string[];
  inferenceEvidence?: {
    configuredProvider: "local" | "hosted";
    modelIdentity: string;
    modelLabelAgreement: string;
    observationSha256: string;
    auditPersistence: "RECORDED" | "UNAVAILABLE" | "OUTCOME_UNKNOWN";
  };
}

const API_BASE = import.meta.env.VITE_API_URL ?? "/api-server/api";

export function AIAssistButton({
  documentType,
  sectionId,
  fieldLabel,
  currentContent,
  onApply,
  className,
  projectId,
}: AIAssistButtonProps) {
  const [state, setState] = useState<"idle" | "loading" | "result" | "error">("idle");
  const [result, setResult] = useState<AssistResult | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [showDataUsed, setShowDataUsed] = useState(false);
  const [applied, setApplied] = useState(false);

  // Local models (Ollama, LM Studio, etc.) can genuinely take up to two
  // minutes to draft a section — much longer than the hosted API's usual
  // few seconds. When we know ahead of time (via /api/ai-config) that the
  // backend is in local mode, set that expectation immediately instead of
  // waiting for elapsed time to escalate the message. Otherwise, keep the
  // original time-based escalation so a slow-but-working request against
  // the hosted API still doesn't look frozen past ~10s.
  const { loadingMessage, elapsedSec } = useEscalatingAiLoadingMessage(
    API_BASE,
    state === "loading",
    {
      slow: (sec) =>
        sec < 8
          ? `Drafting ${fieldLabel}… running on a local AI model, this can take up to 2 minutes.`
          : "Still working — local AI drafts can take up to 2 minutes. Please keep this open.",
      fast: (sec) =>
        sec < 8
          ? `Drafting ${fieldLabel}…`
          : sec < 25
          ? "Still working — analyzing site data and regulatory guidance…"
          : "Still working. If this is running on a local AI model, drafts can take up to 2 minutes — please keep this open.",
    },
  );

  const generate = async () => {
    setState("loading");
    setResult(null);
    setErrorMsg("");
    setApplied(false);

    try {
      const data = await safeFetchJson<AssistResult>(`${API_BASE}/document-assist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentType, sectionId, fieldLabel, currentContent, projectId }),
      });
      setResult(data);
      setState("result");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setErrorMsg(msg);
      setState("error");
    }
  };

  const handleApply = () => {
    if (result?.draft) {
      onApply(result.draft);
      setApplied(true);
    }
  };

  const handleDiscard = () => {
    setState("idle");
    setResult(null);
    setApplied(false);
    setShowDataUsed(false);
  };

  const confidenceColor = {
    high:   "text-green-400",
    medium: "text-yellow-400",
    low:    "text-orange-400",
  };

  return (
    <div className={cn("", className)}>
      {/* Trigger button */}
      {state === "idle" && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={generate}
          className="h-7 px-2 text-xs text-purple-400 hover:text-purple-300 hover:bg-purple-400/10 border border-purple-400/20 hover:border-purple-400/40 gap-1"
        >
          <Sparkles className="h-3 w-3" />
          AI Draft
        </Button>
      )}

      {/* Loading state — copy escalates the longer this runs so a slow
          local-model request never looks frozen (see loadingMessage above). */}
      {state === "loading" && (
        <div
          className={cn(
            "flex items-center gap-2 text-xs rounded-md px-2 py-1 transition-colors",
            elapsedSec >= 25
              ? "text-amber-300 bg-amber-400/10 border border-amber-400/30"
              : "text-purple-400",
          )}
        >
          <Sparkles className={cn("h-3 w-3 shrink-0", elapsedSec < 25 ? "animate-spin" : "animate-pulse")} />
          <span>{loadingMessage}</span>
          {elapsedSec >= 3 && (
            <span className="font-mono text-[10px] text-muted-foreground shrink-0">
              {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, "0")}
            </span>
          )}
        </div>
      )}

      {/* Error state */}
      {state === "error" && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-red-400">Error: {errorMsg}</span>
          <Button type="button" size="sm" variant="ghost" onClick={generate}
            className="h-6 px-2 text-xs text-red-400 hover:text-red-300">
            Retry
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={handleDiscard}
            className="h-6 px-1 text-xs text-muted-foreground">
            <X className="h-3 w-3" />
          </Button>
        </div>
      )}

      {/* Result panel */}
      {state === "result" && result && (
        <div className="mt-2 rounded-lg border border-purple-500/30 bg-purple-950/20 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-purple-500/20">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-purple-400" />
              <span className="text-xs font-semibold text-purple-300">AI Draft — {fieldLabel}</span>
              {result.confidence && (
                <span className={cn("text-[10px] font-mono uppercase", confidenceColor[result.confidence])}>
                  {result.confidence} model-reported confidence
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Button type="button" size="sm" variant="ghost" onClick={generate}
                className="h-6 px-2 text-[11px] text-purple-400 hover:text-purple-300 hover:bg-purple-400/10 gap-1">
                <RefreshCw className="h-3 w-3" />
                Regenerate
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={handleDiscard}
                className="h-6 px-1 text-muted-foreground hover:text-foreground">
                <X className="h-3 w-3" />
              </Button>
            </div>
          </div>

          <div className="px-3 py-2 text-[11px] text-amber-200/90 border-b border-purple-500/20">
            Advisory draft — human review required. Mathematical correctness and model identity are not verified.
            {result.inferenceEvidence ? (
              <>
                <div>
                  Configured provider: {result.inferenceEvidence.configuredProvider}.
                  {" "}Audit: {result.inferenceEvidence.auditPersistence === "RECORDED"
                    ? "write confirmed" : result.inferenceEvidence.auditPersistence === "OUTCOME_UNKNOWN"
                    ? "write outcome unknown; no automatic retry" : "unavailable; draft remains usable"}.
                </div>
                {result.inferenceEvidence.modelLabelAgreement === "DIFFERENT" && (
                  <div>Reported model label differs from the requested label; identity remains unmeasured.</div>
                )}
                <div className="font-mono break-all">Observation checksum: {result.inferenceEvidence.observationSha256}</div>
              </>
            ) : <div>Inference execution evidence is unavailable for this draft.</div>}
          </div>

          {/* Draft text */}
          <div className="px-3 py-3 max-h-64 overflow-y-auto">
            <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap font-serif">
              {result.draft}
            </p>
          </div>

          {/* Data sources toggle */}
          {(result.dataUsed?.length > 0 || result.missingData?.length > 0) && (
            <div className="border-t border-purple-500/20">
              <button
                type="button"
                onClick={() => setShowDataUsed(!showDataUsed)}
                className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] text-purple-400/60 hover:text-purple-400 transition-colors"
              >
                <span>
                  {result.dataUsed?.length > 0
                    ? `Used ${result.dataUsed.length} site data point${result.dataUsed.length !== 1 ? "s" : ""}`
                    : "No site data available"}
                  {result.missingData?.length > 0 && ` · ${result.missingData.length} data gap${result.missingData.length !== 1 ? "s" : ""}`}
                </span>
                {showDataUsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
              {showDataUsed && (
                <div className="px-3 pb-3 space-y-2">
                  {result.dataUsed?.length > 0 && (
                    <div>
                      <p className="text-[10px] font-mono text-green-400/70 uppercase tracking-wider mb-1">Data used</p>
                      <ul className="space-y-0.5">
                        {result.dataUsed.map((d, i) => (
                          <li key={i} className="text-[11px] text-slate-400 flex gap-1.5">
                            <span className="text-green-500/60 mt-0.5">✓</span>{d}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {result.missingData?.length > 0 && (
                    <div>
                      <p className="text-[10px] font-mono text-yellow-400/70 uppercase tracking-wider mb-1">Missing data — add to Project Hub</p>
                      <ul className="space-y-0.5">
                        {result.missingData.map((d, i) => (
                          <li key={i} className="text-[11px] text-slate-400 flex gap-1.5">
                            <span className="text-yellow-500/60 mt-0.5">○</span>{d}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Apply / Discard actions */}
          <div className="flex items-center gap-2 px-3 py-2 border-t border-purple-500/20 bg-purple-950/30">
            <Button
              type="button"
              size="sm"
              onClick={handleApply}
              disabled={applied}
              className={cn(
                "h-7 px-3 text-xs gap-1 transition-all",
                applied
                  ? "bg-green-600/20 text-green-400 border border-green-500/40 cursor-default"
                  : "bg-purple-600 hover:bg-purple-500 text-white",
              )}
            >
              {applied ? (
                <><Check className="h-3 w-3" /> Applied</>
              ) : (
                <><Check className="h-3 w-3" /> Apply to field</>
              )}
            </Button>
            <span className="text-[10px] text-muted-foreground">
              {applied ? "Draft inserted — review and edit as needed." : "Replaces current field content."}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
