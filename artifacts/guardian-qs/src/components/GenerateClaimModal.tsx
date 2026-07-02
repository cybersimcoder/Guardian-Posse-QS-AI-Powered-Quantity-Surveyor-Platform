import { useState } from "react";
import { Bot, Sparkles, CheckCircle2, AlertTriangle, ChevronRight, TrendingUp, Shield, Database, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

import { getApiBase, apiHeaders } from "@/lib/api";
import { safeFetchJson } from "@/lib/aiFetch";
import { useAiLoadingMessage, AI_SLOW_MODEL_NOTICE } from "@/lib/aiConfig";
const API_BASE = getApiBase();

interface AiAgent {
  agentName: string;
  model: string;
  color: string;
  suggestedValue: number;
  confidence: number;
  reasoning: string;
  flags: string[];
}

interface TradeBreakdown {
  trade: string;
  value: number;
  completion: number;
}

interface AiAnalysis {
  suggestedValue: number;
  median: number;
  stdDev: number;
  agreementLevel: string;
  overallCompletion: number;
  totalApprovedBOQ: number;
  tradeBreakdown: TradeBreakdown[];
  agents: AiAgent[];
  sovereign144Hash: string;
  recommendedNotes: string;
  projectName: string;
}

interface GenerateClaimModalProps {
  open: boolean;
  onClose: () => void;
  projectId: number;
  onCreated: (claim: { id: number; claimNumber: number; periodStart: string; periodEnd: string; value: number; status: string; hash: string | null }) => void;
}

const AGENT_ICONS: Record<string, React.ReactNode> = {
  AiOracle: <Eye className="w-4 h-4" />,
  DataWizard: <Database className="w-4 h-4" />,
  ComplianceChief: <Shield className="w-4 h-4" />,
  SecuritySentinel: <TrendingUp className="w-4 h-4" />,
};

const AGENT_COLOR_MAP: Record<string, string> = {
  blue: "text-blue-400 bg-blue-500/10 border-blue-500/30",
  teal: "text-teal-400 bg-teal-500/10 border-teal-500/30",
  violet: "text-violet-400 bg-violet-500/10 border-violet-500/30",
  orange: "text-orange-400 bg-orange-500/10 border-orange-500/30",
};

const AGREEMENT_COLOR: Record<string, string> = {
  UNANIMOUS: "text-primary bg-primary/20 border-primary/30",
  STRONG: "text-cyan-400 bg-cyan-500/20 border-cyan-500/30",
  MODERATE: "text-yellow-400 bg-yellow-500/20 border-yellow-500/30",
  DISPUTED: "text-red-400 bg-red-500/20 border-red-500/30",
};

export function GenerateClaimModal({ open, onClose, projectId, onCreated }: GenerateClaimModalProps) {
  const today = new Date();
  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split("T")[0];
  const lastOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split("T")[0];

  const [periodStart, setPeriodStart] = useState(firstOfMonth);
  const [periodEnd, setPeriodEnd] = useState(lastOfMonth);
  const [notes, setNotes] = useState("");
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<"form" | "analysis" | "done">("form");
  const { loadingMessage: aiLoadingMessage } = useAiLoadingMessage(`${API_BASE}/api`, {
    fast: "",
    slow: AI_SLOW_MODEL_NOTICE,
  });

  const runAiAnalysis = async () => {
    if (!periodStart || !periodEnd) {
      setError("Please select both a start and end date.");
      return;
    }
    setAnalyzing(true);
    setError(null);
    setAnalysis(null);
    try {
      const data = await safeFetchJson<AiAnalysis>(`${API_BASE}/api/projects/${projectId}/claims/ai-assist`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ periodStart, periodEnd }),
      });
      setAnalysis(data);
      if (!notes) setNotes(data.recommendedNotes);
      setStep("analysis");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run AI analysis. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  };

  const submitClaim = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/claims`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ periodStart, periodEnd }),
      });
      if (!res.ok) throw new Error("Failed to create claim");
      const claim = await res.json();
      onCreated({
        id: claim.id,
        claimNumber: claim.claimNumber,
        periodStart: claim.periodStart,
        periodEnd: claim.periodEnd,
        value: claim.totalValue,
        status: claim.status,
        hash: claim.sovereign144Hash,
      });
      setStep("done");
      setTimeout(() => {
        onClose();
        setStep("form");
        setAnalysis(null);
        setNotes("");
      }, 2000);
    } catch {
      setError("Failed to generate claim. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setStep("form");
    setAnalysis(null);
    setNotes("");
    setError(null);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && handleClose()}>
      <DialogContent className="max-w-3xl bg-background border border-border text-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 text-xl font-display">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-cyan-500 flex items-center justify-center">
              <Bot className="w-4 h-4 text-background" />
            </div>
            Generate Progress Claim
            <Badge variant="outline" className="font-mono text-xs border-primary/30 text-primary ml-2">AI-Assisted</Badge>
          </DialogTitle>
        </DialogHeader>

        {step === "done" ? (
          <div className="py-12 flex flex-col items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-primary" />
            </div>
            <p className="text-xl font-bold text-foreground">Claim Generated!</p>
            <p className="text-sm text-muted-foreground">Sovereign 144 hash applied. Closing…</p>
          </div>
        ) : (
          <div className="space-y-5 mt-1">
            {/* Period selector */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Period Start</label>
                <input
                  type="date"
                  value={periodStart}
                  onChange={e => { setPeriodStart(e.target.value); setAnalysis(null); setStep("form"); }}
                  className="w-full rounded-lg border border-border bg-background/50 px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Period End</label>
                <input
                  type="date"
                  value={periodEnd}
                  onChange={e => { setPeriodEnd(e.target.value); setAnalysis(null); setStep("form"); }}
                  className="w-full rounded-lg border border-border bg-background/50 px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>
            </div>

            {/* Notes field */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Claim Notes</label>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                rows={2}
                placeholder="AI will suggest notes after analysis…"
                className="w-full rounded-lg border border-border bg-background/50 px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/50 transition-colors resize-none"
              />
            </div>

            {/* Analyse button */}
            {step === "form" && (
              <>
                <Button
                  onClick={runAiAnalysis}
                  disabled={analyzing}
                  className="w-full bg-primary/10 text-primary border border-primary/40 hover:bg-primary/20 font-bold"
                  variant="outline"
                >
                  {analyzing ? (
                    <>
                      <div className="w-4 h-4 mr-2 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                      4-Agent Consensus Running…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 mr-2" />
                      Run AI Analysis (4-Agent Consensus)
                    </>
                  )}
                </Button>
                {aiLoadingMessage && (
                  <p className="text-[11px] text-amber-400 text-center -mt-2">
                    {aiLoadingMessage}
                  </p>
                )}
              </>
            )}

            {error && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {/* Analysis results */}
            {analysis && step === "analysis" && (
              <ScrollArea className="max-h-[380px]">
                <div className="space-y-4 pr-1">
                  {/* Consensus header */}
                  <div className="bg-card border border-border rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">4-Agent Consensus Result</p>
                      <Badge className={`text-xs border ${AGREEMENT_COLOR[analysis.agreementLevel] ?? "text-primary bg-primary/10"}`}>
                        {analysis.agreementLevel}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-3 mb-3">
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground mb-1">Suggested Value</p>
                        <p className="text-2xl font-mono font-bold text-primary">${analysis.suggestedValue.toLocaleString()}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground mb-1">Median</p>
                        <p className="text-2xl font-mono font-bold text-foreground">${analysis.median.toLocaleString()}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-muted-foreground mb-1">Std Dev</p>
                        <p className="text-2xl font-mono font-bold text-muted-foreground">±${analysis.stdDev.toLocaleString()}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground bg-background/50 rounded-lg px-3 py-2">
                      <CheckCircle2 className="w-3 h-3 text-cyan-500 shrink-0" />
                      <span className="font-mono truncate">{analysis.sovereign144Hash.substring(0, 40)}…</span>
                    </div>
                  </div>

                  {/* Trade breakdown */}
                  <div className="bg-card border border-border rounded-xl p-4">
                    <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Trade Breakdown (from BOQ)</p>
                    <div className="space-y-2">
                      {analysis.tradeBreakdown.map(t => {
                        const pct = analysis.totalApprovedBOQ > 0 ? (t.value / analysis.totalApprovedBOQ) * 100 : 0;
                        return (
                          <div key={t.trade}>
                            <div className="flex justify-between items-center mb-1">
                              <span className="text-xs text-foreground">{t.trade}</span>
                              <div className="flex items-center gap-3">
                                <span className="text-xs text-muted-foreground">{t.completion}% complete</span>
                                <span className="text-xs font-mono font-bold text-foreground">${t.value.toLocaleString()}</span>
                              </div>
                            </div>
                            <div className="h-1.5 rounded-full bg-border overflow-hidden">
                              <div className="h-full rounded-full bg-gradient-to-r from-primary to-cyan-500" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Agent breakdown */}
                  <div className="space-y-2">
                    <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Agent Valuations</p>
                    {analysis.agents.map(agent => (
                      <div key={agent.agentName} className={`rounded-xl border p-3 ${AGENT_COLOR_MAP[agent.color] ?? "text-foreground bg-card border-border"}`}>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            {AGENT_ICONS[agent.agentName]}
                            <span className="text-xs font-bold">{agent.agentName}</span>
                            <span className="text-[10px] opacity-60">{agent.model}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] opacity-70">{agent.confidence}% conf.</span>
                            <span className="text-sm font-mono font-bold">${agent.suggestedValue.toLocaleString()}</span>
                          </div>
                        </div>
                        <p className="text-[11px] opacity-80 leading-relaxed">{agent.reasoning}</p>
                        {agent.flags.map((flag, i) => (
                          <div key={i} className="flex items-start gap-1.5 mt-2">
                            <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0 text-yellow-400" />
                            <p className="text-[10px] text-yellow-400">{flag}</p>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>

                  {/* Recommended notes */}
                  <div className="bg-background/50 rounded-lg p-3">
                    <p className="text-xs font-mono text-primary uppercase tracking-wider mb-2">AI Recommended Notes</p>
                    <p className="text-xs text-muted-foreground leading-relaxed">{analysis.recommendedNotes}</p>
                    <button
                      className="mt-2 text-[10px] text-primary hover:underline flex items-center gap-1"
                      onClick={() => setNotes(analysis.recommendedNotes)}
                    >
                      <ChevronRight className="w-3 h-3" /> Apply to claim notes
                    </button>
                  </div>

                  {/* Action buttons */}
                  <div className="flex gap-3 pt-1">
                    <Button
                      variant="outline"
                      onClick={runAiAnalysis}
                      disabled={analyzing}
                      className="flex-1 text-foreground border-border hover:border-primary/50"
                    >
                      <Sparkles className="w-3 h-3 mr-1" /> Re-analyse
                    </Button>
                    <Button
                      onClick={submitClaim}
                      disabled={submitting}
                      className="flex-1 bg-primary text-primary-foreground font-bold"
                    >
                      {submitting ? (
                        <>
                          <div className="w-4 h-4 mr-2 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                          Generating…
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 mr-2" />
                          Generate Claim ${analysis.suggestedValue.toLocaleString()}
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </ScrollArea>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
