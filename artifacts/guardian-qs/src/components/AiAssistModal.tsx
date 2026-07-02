import { useState } from "react";
import { Bot, Sparkles, X, ChevronRight, BookOpen, AlertTriangle, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { safeFetchJson } from "@/lib/aiFetch";
import { useAiLoadingMessage, AI_SLOW_MODEL_NOTICE } from "@/lib/aiConfig";

interface AiAssistResponse {
  answer: string;
  confidence: "high" | "medium" | "low";
  regulatoryReferences: string[];
  recommendations: string[];
  suggestedValues?: Record<string, unknown> | null;
}

interface AiAssistModalProps {
  open: boolean;
  onClose: () => void;
  context: string;
  contextLabel?: string;
  initialQuestion?: string;
  currentData?: Record<string, unknown>;
  onApplySuggestion?: (values: Record<string, unknown>) => void;
}

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

const QUICK_QUESTIONS: Record<string, string[]> = {
  classification: [
    "What classification should I use for an area where radioactive materials were stored?",
    "What is the difference between Class 1 and Class 2?",
    "How large can a Class 1 survey unit be?",
    "How many samples are required for Class 1?",
  ],
  new_survey: [
    "What regulatory framework applies to NRC-licensed facilities?",
    "What are the standard alpha and beta values for MARSSIM?",
    "What is the difference between scoping and final status surveys?",
    "What release scenario should I choose for industrial sites?",
  ],
  measurement: [
    "How do I measure background radiation?",
    "What instruments are best for alpha contamination?",
    "What is the DCGL_W vs DCGL_EMC difference?",
    "How does scanning coverage work for Class 1 areas?",
  ],
  survey_unit: [
    "What is the maximum area for a Class 1 structure survey unit?",
    "How do I determine the minimum sample count?",
    "Can I combine multiple rooms into one survey unit?",
    "What is a reference area and how do I select one?",
  ],
  upload: [
    "What types of photos should I upload for a MARSSIM survey?",
    "Should panoramas or individual shots be prioritized?",
    "What photo documentation is required for regulatory compliance?",
    "How should photos be organized by survey unit?",
  ],
  statistical_test: [
    "What is the Wilcoxon Rank Sum test?",
    "What does it mean when a unit fails the statistical test?",
    "How is the EMC check different from the WRS test?",
    "What should I do if my unit is inconclusive?",
  ],
};

export function AiAssistModal({
  open, onClose, context, contextLabel, initialQuestion, currentData, onApplySuggestion
}: AiAssistModalProps) {
  const [question, setQuestion] = useState(initialQuestion || "");
  const [response, setResponse] = useState<AiAssistResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { loadingMessage: aiLoadingMessage } = useAiLoadingMessage(`${API_BASE}/api`, {
    fast: "",
    slow: AI_SLOW_MODEL_NOTICE,
  });

  const quickQuestions = QUICK_QUESTIONS[context] || QUICK_QUESTIONS["new_survey"];

  const handleAsk = async (q?: string) => {
    const finalQuestion = q || question;
    if (!finalQuestion.trim()) return;

    setLoading(true);
    setError(null);
    setResponse(null);
    if (q) setQuestion(q);

    try {
      const data = await safeFetchJson<AiAssistResponse>(`${API_BASE}/api/marssim/ai-assist`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ context, question: finalQuestion, currentData }),
      });
      setResponse(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get AI assistance. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const confidenceColor: Record<string, string> = {
    high: "bg-primary/20 text-primary border-primary/30",
    medium: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
    low: "bg-orange-500/20 text-orange-400 border-orange-500/30",
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-2xl bg-background border border-border text-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3 text-xl font-display">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-cyan-500 flex items-center justify-center">
              <Bot className="w-4 h-4 text-background" />
            </div>
            MARSSIM AI Assistant
            {contextLabel && (
              <Badge variant="outline" className="font-mono text-xs ml-2 border-primary/30 text-primary">
                {contextLabel}
              </Badge>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          {/* Quick questions */}
          <div className="space-y-2">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Quick questions</p>
            <div className="flex flex-wrap gap-2">
              {quickQuestions.map((q, i) => (
                <button
                  key={i}
                  onClick={() => handleAsk(q)}
                  className="text-xs px-3 py-1.5 rounded-full border border-border bg-card hover:border-primary/50 hover:text-primary transition-colors text-left"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Custom question input */}
          <div className="relative">
            <Textarea
              value={question}
              onChange={e => setQuestion(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleAsk();
                }
              }}
              placeholder="Ask any MARSSIM or regulatory compliance question..."
              maxLength={600}
              className="bg-background/50 border-border resize-none min-h-[80px] pr-24"
            />
            <Button
              onClick={() => handleAsk()}
              disabled={loading || !question.trim()}
              size="sm"
              className="absolute bottom-3 right-3 bg-primary text-primary-foreground h-8"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Sparkles className="w-3 h-3 mr-1" /> Ask
                </>
              )}
            </Button>
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="p-6 text-center animate-pulse">
              <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-3">
                <Bot className="w-5 h-5 text-primary" />
              </div>
              <p className="text-sm text-muted-foreground font-mono">Consulting MARSSIM framework...</p>
              {aiLoadingMessage && (
                <p className="text-xs text-amber-400 font-mono mt-2">
                  {aiLoadingMessage}
                </p>
              )}
            </div>
          )}

          {/* Response */}
          {response && !loading && (
            <ScrollArea className="max-h-[400px]">
              <div className="space-y-4 pr-3">
                {/* Confidence badge */}
                <div className="flex items-center justify-between">
                  <p className="text-xs font-mono text-muted-foreground uppercase">AI Response</p>
                  <Badge className={`text-xs ${confidenceColor[response.confidence]}`}>
                    {response.confidence === "high" ? <CheckCircle className="w-3 h-3 mr-1" /> : <AlertTriangle className="w-3 h-3 mr-1" />}
                    {response.confidence} confidence
                  </Badge>
                </div>

                {/* Answer */}
                <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                  <p className="text-sm text-foreground leading-relaxed">{response.answer}</p>

                  {/* Recommendations */}
                  {response.recommendations.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-border">
                      <p className="text-xs font-mono text-primary uppercase tracking-wider">Recommendations</p>
                      <ul className="space-y-1.5">
                        {response.recommendations.map((rec, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                            <ChevronRight className="w-3 h-3 mt-0.5 text-primary shrink-0" />
                            {rec}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Suggested values */}
                  {response.suggestedValues && onApplySuggestion && (
                    <div className="pt-2 border-t border-border">
                      <Button
                        size="sm"
                        onClick={() => {
                          onApplySuggestion(response.suggestedValues!);
                          onClose();
                        }}
                        className="bg-primary/20 text-primary border border-primary/30 hover:bg-primary/30 h-8 text-xs"
                        variant="outline"
                      >
                        <Sparkles className="w-3 h-3 mr-1" /> Apply Suggested Values
                      </Button>
                    </div>
                  )}
                </div>

                {/* Regulatory references */}
                {response.regulatoryReferences.length > 0 && (
                  <div className="bg-background/50 rounded-lg p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-3 h-3 text-cyan-500" />
                      <p className="text-xs font-mono text-cyan-500 uppercase tracking-wider">Regulatory References</p>
                    </div>
                    <ul className="space-y-1">
                      {response.regulatoryReferences.map((ref, i) => (
                        <li key={i} className="text-xs text-muted-foreground font-mono">• {ref}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </ScrollArea>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
